#include "http/StatusJson.h"

#include "http/ApiNames.h"
#include "http/JsonWriter.h"

namespace http {

namespace {

void printerState(JsonWriter& json, std::string_view name, printer::PrinterState state) {
    json.key(name).beginObject().key("state").string(ApiNames::of(state)).endObject();
}

void job(JsonWriter& json, const printer::JobStatus& job) {
    json.beginObject();
    json.key("id").string(job.id);
    json.key("printer").string(ApiNames::of(job.printer));
    json.key("media").string(job.media);
    json.key("state").string(ApiNames::of(job.state));
    json.key("copies").number(job.copies);
    json.key("copiesSent").number(job.copiesSent);
    json.key("error");
    if (job.error == printer::JobError::None) {
        json.null();
    } else {
        json.string(ApiNames::of(job.error));
    }
    json.endObject();
}

}  // namespace

std::string StatusJson::build(const StatusView& view) {
    JsonWriter json;
    json.beginObject();
    json.key("connected").boolean(view.connected);
    json.key("checked").string(ApiNames::of(view.checked));
    printerState(json, "label", view.label);
    printerState(json, "tape", view.tape);
    json.key("busy").boolean(view.busy);
    json.key("job");
    if (view.job) {
        job(json, *view.job);
    } else {
        json.null();
    }
    json.key("version").string(view.version);
    json.key("uptimeMs").number(view.uptimeMs);

    json.key("time");
    if (view.time) {
        json.number(*view.time);
    } else {
        json.null();
    }
    json.key("timeSource").string(ApiNames::of(view.timeSource));
    // Empty until the OTA slice.
    json.key("update").beginObject();
    json.key("available").boolean(false);
    json.key("latest").null();
    json.key("checkedAgoS").null();
    json.endObject();
    json.key("ota").beginObject();
    json.key("state").string("idle");
    json.key("done").number(0);
    json.key("total").number(0);
    json.endObject();
    json.key("lastUpdate").null();

    json.endObject();
    return json.text();
}

}  // namespace http
