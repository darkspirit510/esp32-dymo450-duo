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
#include "http/StatusJson.h"

namespace http {

namespace {

constexpr const char* kTag = "api";
/// Far more than any Device setting body needs; a longer one is refused unread.
constexpr size_t kMaxSettingBody = 512;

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

/// Fills `into` from the body; false if it ended or broke off first.
bool readAll(BodyReader& body, std::span<uint8_t> into) {
    size_t filled = 0;
    while (filled < into.size()) {
        const size_t count = body.read(into.subspan(filled));
        if (count == 0) {
            return false;
        }
        filled += count;
    }
    return true;
}

/// Only `printer` and `now` are read; anything else in the query is ignored, however it is written.
std::optional<printer::Printer> statusPrinter(std::string_view query) {
    const auto params = QueryParams::lenient(query);
    // `now` (browser epoch ms) feeds the Device clock in a later slice; it must already be well-formed.
    if (params.text("now") && !params.number("now", 0, UINT64_MAX)) {
        return std::nullopt;
    }
    return ApiNames::printerFrom(params.text("printer"));
}

}  // namespace

DesignerApi::DesignerApi(
    printer::PrinterCore& core,
    const settings::LastMediaRecorder& lastMedia,
    settings::HostnameSetting& hostname,
    NetworkInfoSource& network,
    WifiReset& wifiReset,
    std::string version
)
    : core_(core),
      lastMedia_(lastMedia),
      hostname_(hostname),
      network_(network),
      wifiReset_(wifiReset),
      version_(std::move(version)) {}

ApiResponse DesignerApi::print(std::string_view query, size_t contentLength, BodyReader& body) {
    auto request = PrintQueryParser::parse(query, contentLength);
    if (!request) {
        return error(request.error());
    }
    {
        // Checked before the upload is taken, so a busy or unplugged printer never costs a 368 KB read.
        const std::lock_guard<std::mutex> lock(core_.mutex());
        if (core_.runner().busy()) {
            return error(ApiError::Busy);
        }
        if (!core_.session().connected()) {
            return error(ApiError::PrinterDisconnected);
        }
    }
    // Above 16 KB malloc lands in PSRAM (CONFIG_SPIRAM_MALLOC_ALWAYSINTERNAL), and the body is never logged.
    request->raster.resize(contentLength);
    if (!readAll(body, request->raster)) {
        ESP_LOGW(kTag, "print body broke off before %u bytes", static_cast<unsigned>(contentLength));
        return error(ApiError::BadRequest);
    }
    const std::lock_guard<std::mutex> lock(core_.mutex());
    // Another print may have started while this body was read; the runner refuses it then.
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
    const auto asked = statusPrinter(query);
    if (!asked) {
        return error(ApiError::BadRequest);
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
        view.busy = core_.runner().busy();
        view.job = core_.runner().job();
        view.uptimeMs = core_.clock().nowMs();
    }
    view.version = version_;
    return {200, StatusJson::build(view)};
}

ApiResponse DesignerApi::device() {
    DeviceView view;
    view.version = version_;
    view.hostname = hostname_.current();
    view.network = network_.read();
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
    if (contentLength > kMaxSettingBody) {
        return error(ApiError::BadRequest);
    }
    std::vector<uint8_t> bytes(contentLength);
    if (!readAll(body, bytes)) {
        return error(ApiError::BadRequest);
    }
    const auto fields = JsonFields::parse(std::string_view(reinterpret_cast<const char*>(bytes.data()), bytes.size()));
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
    if (runner.busy()) {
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
    return core_.runner().busy();
}

ApiResponse DesignerApi::error(ApiError error) {
    JsonWriter json;
    json.beginObject().key("error").string(ApiNames::of(error)).endObject();
    return {ApiNames::httpStatus(error), json.text()};
}

}  // namespace http
