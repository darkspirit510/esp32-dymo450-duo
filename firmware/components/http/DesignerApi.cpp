#include "http/DesignerApi.h"

#include <mutex>
#include <optional>
#include <vector>

#include "esp_log.h"
#include "http/ApiNames.h"
#include "http/DeviceJson.h"
#include "http/JsonWriter.h"
#include "http/PrintQueryParser.h"
#include "http/QueryParams.h"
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

std::optional<printer::Printer> statusPrinter(std::string_view query) {
    const auto params = QueryParams::parse(query);
    if (!params) {
        return std::nullopt;
    }
    // `now` (browser epoch ms) feeds the Device clock in a later slice; it must already be well-formed.
    if (params->text("now") && !params->number("now", 0, UINT64_MAX)) {
        return std::nullopt;
    }
    const auto name = params->text("printer");
    if (name == "tape") {
        return printer::Printer::Tape;
    }
    if (name == "label") {
        return printer::Printer::Label;
    }
    return std::nullopt;
}

}  // namespace

DesignerApi::DesignerApi(
    printer::PrinterCore& core,
    const settings::LastMediaRecorder& lastMedia,
    NetworkInfoSource& network,
    std::string version
)
    : core_(core), lastMedia_(lastMedia), network_(network), version_(std::move(version)) {}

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
    view.network = network_.read();
    {
        // The job runner writes the Last printed Media from the printer task, under the same mutex.
        const std::lock_guard<std::mutex> lock(core_.mutex());
        view.lastMedia = lastMedia_.current();
    }
    return {200, DeviceJson::build(view)};
}

ApiResponse DesignerApi::error(ApiError error) {
    JsonWriter json;
    json.beginObject().key("error").string(ApiNames::of(error)).endObject();
    return {ApiNames::httpStatus(error), json.text()};
}

}  // namespace http
