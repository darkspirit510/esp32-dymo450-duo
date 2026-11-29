#include "http/DiagnosticsApi.h"

#include <mutex>
#include <optional>

#include "esp_log.h"
#include "http/ApiNames.h"
#include "http/DesignerApi.h"
#include "http/JsonWriter.h"
#include "http/QueryParams.h"
#include "http/RequestBody.h"

namespace http {

namespace {

constexpr const char* kTag = "diag";

void job(JsonWriter& json, const diagnostics::JobRecord& record) {
    const printer::JobStatus& status = record.status;
    json.beginObject();
    json.key("id").string(status.id);
    json.key("printer").string(ApiNames::of(status.printer));
    json.key("media").string(status.media);
    json.key("copies").number(status.copies);
    json.key("copiesSent").number(status.copiesSent);
    json.key("state").string(ApiNames::of(status.state));
    json.key("error");
    if (status.error == printer::JobError::None) {
        json.null();
    } else {
        json.string(ApiNames::of(status.error));
    }
    json.key("uptimeMs").number(record.uptimeMs);
    json.endObject();
}

}  // namespace

DiagnosticsApi::DiagnosticsApi(
    printer::PrinterCore& core,
    const diagnostics::JobHistory& history,
    diagnostics::DeviceLog& log,
    diagnostics::ResetReason resetReason,
    std::string bootId
)
    : core_(core),
      history_(history),
      log_(log),
      resetReason_(resetReason),
      bootId_(std::move(bootId)) {}

ApiResponse DiagnosticsApi::diagnostics() {
    JsonWriter json;
    json.beginObject();
    json.key("resetReason").string(ApiNames::of(resetReason_));
    {
        // The printer task records jobs under the core's mutex.
        const std::lock_guard<std::mutex> lock(core_.mutex());
        json.key("uptimeMs").number(core_.clock().nowMs());
        json.key("bootId").string(bootId_);
        json.key("verbose").boolean(log_.verbose());
        json.key("jobs").beginArray();
        for (const auto& record : history_.jobs()) {
            job(json, record);
        }
        json.endArray();
    }
    json.endObject();
    return {200, json.text()};
}

ApiResponse DiagnosticsApi::logs(std::string_view query) {
    const auto params = QueryParams::lenient(query);
    std::optional<uint64_t> after = 0;
    if (params.text("after")) {
        after = params.number("after");
    }
    if (!after) {
        return DesignerApi::error(ApiError::BadRequest);
    }
    JsonWriter json;
    json.beginObject();
    json.key("bootId").string(bootId_);
    // The entries are written straight from the ring under the log's lock, so nothing in here may log.
    // `next` and `dropped` come from the same read, so they follow the entries.
    json.key("entries").beginArray();
    const diagnostics::LogPage page = log_.readAfter(static_cast<uint32_t>(*after), [&](const diagnostics::LogEntry& entry) {
        json.beginObject();
        json.key("seq").number(entry.seq);
        json.key("uptimeMs").number(entry.uptimeMs);
        json.key("level").string(ApiNames::of(entry.level));
        json.key("tag").string(entry.tag);
        json.key("msg").string(entry.msg);
        json.endObject();
    });
    json.endArray();
    json.key("next").number(page.next);
    json.key("dropped").number(page.dropped);
    json.endObject();
    return {200, json.text()};
}

ApiResponse DiagnosticsApi::putVerbose(size_t contentLength, BodyReader& body) {
    const auto fields = RequestBody::setting(contentLength, body);
    const auto verbose = fields ? fields->boolean("verbose") : std::nullopt;
    if (!verbose) {
        return DesignerApi::error(ApiError::BadRequest);
    }
    log_.setVerbose(*verbose);
    ESP_LOGI(kTag, "Verbose logging %s", *verbose ? "on" : "off");
    return {200, "{}"};
}

}  // namespace http
