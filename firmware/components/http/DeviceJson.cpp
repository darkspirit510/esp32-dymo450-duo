#include "http/DeviceJson.h"

#include "http/ApiNames.h"
#include "http/JsonWriter.h"

namespace http {

namespace {

void optionalString(JsonWriter& json, std::string_view name, const std::optional<std::string>& value) {
    json.key(name);
    if (value) {
        json.string(*value);
    } else {
        json.null();
    }
}

void lastMedia(JsonWriter& json, const settings::LastMedia& lastMedia) {
    json.key("lastMedia").beginObject();
    if (lastMedia.label) {
        json.key("label").string(*lastMedia.label);
    }
    if (lastMedia.tape) {
        json.key("tape").beginObject();
        json.key("media").string(lastMedia.tape->media);
        json.key("tapeType").number(lastMedia.tape->tapeType);
        json.endObject();
    }
    if (lastMedia.latest) {
        json.key("latest").string(ApiNames::of(*lastMedia.latest));
    }
    json.endObject();
}

}  // namespace

std::string DeviceJson::build(const DeviceView& view) {
    JsonWriter json;
    json.beginObject();
    json.key("version").string(view.version);
    json.key("hostname").string(view.hostname);
    optionalString(json, "ip", view.network.ip);
    optionalString(json, "ssid", view.network.ssid);
    json.key("rssi");
    if (view.network.rssi) {
        json.number(*view.network.rssi);
    } else {
        json.null();
    }
    json.key("mac").string(view.network.mac);

    json.key("ntp").beginObject();
    json.key("configured").string(view.ntp.configured);
    optionalString(json, "inUse", view.ntp.inUse);
    json.key("lastSyncAgoS");
    if (view.ntp.lastSyncAgoS) {
        json.number(*view.ntp.lastSyncAgoS);
    } else {
        json.null();
    }
    json.endObject();

    lastMedia(json, view.lastMedia);
    json.endObject();
    return json.text();
}

}  // namespace http
