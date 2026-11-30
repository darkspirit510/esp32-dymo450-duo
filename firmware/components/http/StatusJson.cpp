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

void updateCheck(JsonWriter& json, const ota::UpdateInfo& update) {
    json.beginObject();
    json.key("available").boolean(update.available);
    json.key("latest");
    if (update.latest) {
        json.string(*update.latest);
    } else {
        json.null();
    }
    json.key("checkedAgoS");
    if (update.checkedAgoS) {
        json.number(*update.checkedAgoS);
    } else {
        json.null();
    }
    json.endObject();
}

void otaProgress(JsonWriter& json, const ota::OtaProgress& progress) {
    json.key("ota").beginObject();
    json.key("state").string(ApiNames::of(progress.state));
    json.key("done").number(static_cast<int64_t>(progress.done));
    json.key("total").number(static_cast<int64_t>(progress.total));
    json.key("error");
    if (progress.error) {
        json.string(ApiNames::of(ApiNames::errorOf(*progress.error)));
    } else {
        json.null();
    }
    json.endObject();
}

}  // namespace

std::string StatusJson::update(const ota::UpdateInfo& update) {
    JsonWriter json;
    updateCheck(json, update);
    return json.text();
}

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
    json.key("update");
    updateCheck(json, view.update);
    otaProgress(json, view.ota);
    json.key("lastUpdate");
    if (view.lastUpdate) {
        json.beginObject();
        json.key("result").string(ApiNames::of(view.lastUpdate->result));
        json.key("version").string(view.lastUpdate->version);
        json.endObject();
    } else {
        json.null();
    }

    json.endObject();
    return json.text();
}

}  // namespace http
