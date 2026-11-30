#include "http/DesignerApi.h"

#include <mutex>
#include <optional>
#include <vector>

#include "esp_log.h"
#include "http/ApiNames.h"
#include "http/DeviceJson.h"
#include "http/JsonFields.h"
#include "http/JsonWriter.h"
#include "http/PrintQueryParser.h"
#include "http/QueryParams.h"
#include "http/RequestBody.h"
#include "http/StatusJson.h"

namespace http {

namespace {

constexpr const char* kTag = "api";

ApiError errorOf(printer::StartRefusal refusal) {
    switch (refusal) {
        case printer::StartRefusal::Busy:
            return ApiError::Busy;
        case printer::StartRefusal::PrinterDisconnected:
            return ApiError::PrinterDisconnected;
        case printer::StartRefusal::BadRequest:
            return ApiError::BadRequest;
    }
    return ApiError::BadRequest;
}

/// Only `printer` and `now` are read; anything else in the query is ignored, however it is written.
std::optional<printer::Printer> statusPrinter(const QueryParams& params) {
    // `now` is the browser's epoch ms; it must be plain digits when it is there.
    if (params.text("now") && !params.number("now", 0, INT64_MAX)) {
        return std::nullopt;
    }
    return ApiNames::printerFrom(params.text("printer"));
}

}  // namespace

DesignerApi::DesignerApi(
    printer::PrinterCore& core,
    const settings::LastMediaRecorder& lastMedia,
    settings::HostnameSetting& hostname,
    settings::NtpServerSetting& ntpServer,
    NtpInfoSource& ntp,
    device_clock::DeviceClock& deviceClock,
    NetworkInfoSource& network,
    WifiReset& wifiReset,
    const UpdateStatusSource& updates,
    std::string version
)
    : core_(core),
      lastMedia_(lastMedia),
      hostname_(hostname),
      ntpServer_(ntpServer),
      ntp_(ntp),
      deviceClock_(deviceClock),
      network_(network),
      wifiReset_(wifiReset),
      updates_(updates),
      version_(std::move(version)) {}

ApiResponse DesignerApi::print(std::string_view query, size_t contentLength, BodyReader& body) {
    auto request = PrintQueryParser::parse(query, contentLength);
    if (!request) {
        return error(request.error());
    }
    {
        // Checked before the upload is taken, so a busy or unplugged printer never costs a 368 KB read.
        const std::lock_guard<std::mutex> lock(core_.mutex());
        if (core_.busy()) {
            return error(ApiError::Busy);
        }
        if (!core_.session().connected()) {
            return error(ApiError::PrinterDisconnected);
        }
    }
    // Above 16 KB malloc lands in PSRAM (CONFIG_SPIRAM_MALLOC_ALWAYSINTERNAL), and the body is never logged.
    request->raster.resize(contentLength);
    if (!RequestBody::readAll(body, request->raster)) {
        ESP_LOGW(kTag, "print body broke off before %u bytes", static_cast<unsigned>(contentLength));
        return error(ApiError::BadRequest);
    }
    const std::lock_guard<std::mutex> lock(core_.mutex());
    // Another print or an update may have started while this body was read.
    if (core_.busy()) {
        return error(ApiError::Busy);
    }
    const auto id = core_.runner().start(std::move(*request));
    if (!id) {
        return error(errorOf(id.error()));
    }
    JsonWriter json;
    json.beginObject().key("id").string(*id).endObject();
    return {202, json.text()};
}

ApiResponse DesignerApi::cancel() {
    const std::lock_guard<std::mutex> lock(core_.mutex());
    if (core_.runner().cancel()) {
        return {202, "{}"};
    }
    return {200, "{}"};
}

ApiResponse DesignerApi::status(std::string_view query) {
    const auto params = QueryParams::lenient(query);
    const auto asked = statusPrinter(params);
    if (!asked) {
        return error(ApiError::BadRequest);
    }
    // Zero is no time anyone means; the clock itself ignores browser time once NTP synced.
    const auto now = params.number("now", 1, INT64_MAX);
    if (now) {
        deviceClock_.browserTime(static_cast<int64_t>(*now));
    }
    StatusView view;
    {
        const std::lock_guard<std::mutex> lock(core_.mutex());
        auto& poller = core_.poller();
        poller.request(*asked);
        view.connected = core_.session().connected();
        view.checked = poller.checked();
        view.label = poller.state(printer::Printer::Label);
        view.tape = poller.state(printer::Printer::Tape);
        view.busy = core_.busy();
        view.job = core_.runner().job();
        view.uptimeMs = core_.clock().nowMs();
    }
    view.version = version_;
    view.time = deviceClock_.wallMs(view.uptimeMs);
    view.timeSource = deviceClock_.source();
    view.update = updates_.update();
    view.ota = updates_.progress();
    view.lastUpdate = updates_.lastUpdate();
    return {200, StatusJson::build(view)};
}

ApiResponse DesignerApi::device() {
    DeviceView view;
    view.version = version_;
    view.hostname = hostname_.current();
    view.network = network_.read();
    view.ntp.configured = ntpServer_.configured();
    view.ntp.inUse = ntp_.serverInUse();
    if (const auto sinceSync = deviceClock_.msSinceNtpSync()) {
        view.ntp.lastSyncAgoS = *sinceSync / 1000;
    }
    {
        // The job runner writes the Last printed Media from the printer task, under the same mutex.
        const std::lock_guard<std::mutex> lock(core_.mutex());
        view.lastMedia = lastMedia_.current();
    }
    return {200, DeviceJson::build(view)};
}

ApiResponse DesignerApi::putHostname(size_t contentLength, BodyReader& body) {
    if (busy()) {
        return error(ApiError::Busy);
    }
    const auto fields = RequestBody::setting(contentLength, body);
    const auto hostname = fields ? fields->string("hostname") : std::nullopt;
    if (!hostname) {
        return error(ApiError::BadRequest);
    }
    if (!hostname_.set(*hostname)) {
        return error(ApiError::InvalidHostname);
    }
    ESP_LOGI(kTag, "hostname is now %s", hostname->c_str());
    return {200, "{}"};
}

ApiResponse DesignerApi::putNtpServer(size_t contentLength, BodyReader& body) {
    const auto fields = RequestBody::setting(contentLength, body);
    const auto server = fields ? fields->string("ntpServer") : std::nullopt;
    if (!server) {
        return error(ApiError::BadRequest);
    }
    if (!ntpServer_.set(*server)) {
        return error(ApiError::InvalidNtpServer);
    }
    ESP_LOGI(kTag, "NTP server is now %s", server->empty() ? "automatic" : server->c_str());
    return {200, "{}"};
}

ApiResponse DesignerApi::forgetWifi() {
    if (busy()) {
        return error(ApiError::Busy);
    }
    ESP_LOGI(kTag, "Forget Wi-Fi: back to Setup mode");
    wifiReset_.request();
    return {202, "{}"};
}

std::expected<ApiDownload, ApiResponse> DesignerApi::lastJob() {
    const std::lock_guard<std::mutex> lock(core_.mutex());
    auto& runner = core_.runner();
    if (core_.busy()) {
        return std::unexpected(error(ApiError::Busy));
    }
    auto copy = runner.lastCopy();
    if (!copy) {
        return std::unexpected(error(ApiError::NoJob));
    }
    const auto& job = *runner.job();
    return ApiDownload{"job-" + job.id + "-" + job.media + ".bin", std::move(*copy)};
}

bool DesignerApi::busy() {
    const std::lock_guard<std::mutex> lock(core_.mutex());
    return core_.busy();
}

ApiResponse DesignerApi::error(ApiError error) {
    JsonWriter json;
    json.beginObject().key("error").string(ApiNames::of(error)).endObject();
    return {ApiNames::httpStatus(error), json.text()};
}

}  // namespace http
