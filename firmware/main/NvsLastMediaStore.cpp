#include "NvsLastMediaStore.h"

#include <optional>
#include <string>

#include "esp_log.h"
#include "nvs.h"

namespace {

constexpr const char* kTag = "last_media";
constexpr const char* kNamespace = "last_media";
constexpr uint8_t kLatestLabel = 0;
constexpr uint8_t kLatestTape = 1;
/// Longer than any slug the print API accepts.
constexpr size_t kMaxSlug = 48;

std::optional<std::string> readString(nvs_handle_t handle, const char* key) {
    char value[kMaxSlug] = {};
    size_t length = sizeof(value);
    if (nvs_get_str(handle, key, value, &length) != ESP_OK) {
        return std::nullopt;
    }
    return std::string(value);
}

std::optional<uint8_t> readU8(nvs_handle_t handle, const char* key) {
    uint8_t value = 0;
    if (nvs_get_u8(handle, key, &value) != ESP_OK) {
        return std::nullopt;
    }
    return value;
}

}  // namespace

settings::LastMedia NvsLastMediaStore::load() {
    settings::LastMedia lastMedia;
    nvs_handle_t handle = 0;
    if (nvs_open(kNamespace, NVS_READONLY, &handle) != ESP_OK) {
        // Nothing printed yet on this device: the namespace doesn't exist.
        return lastMedia;
    }
    lastMedia.label = readString(handle, "label");
    if (const auto tape = readString(handle, "tape")) {
        lastMedia.tape = settings::LastMedia::Tape{*tape, readU8(handle, "tapeType").value_or(0)};
    }
    if (const auto latest = readU8(handle, "latest")) {
        lastMedia.latest = *latest == kLatestTape ? printer::Printer::Tape : printer::Printer::Label;
    }
    nvs_close(handle);
    return lastMedia;
}

void NvsLastMediaStore::save(const settings::LastMedia& lastMedia) {
    nvs_handle_t handle = 0;
    esp_err_t err = nvs_open(kNamespace, NVS_READWRITE, &handle);
    if (err != ESP_OK) {
        ESP_LOGE(kTag, "nvs_open failed: %s", esp_err_to_name(err));
        return;
    }
    if (lastMedia.label) {
        err = nvs_set_str(handle, "label", lastMedia.label->c_str());
    }
    if (err == ESP_OK && lastMedia.tape) {
        err = nvs_set_str(handle, "tape", lastMedia.tape->media.c_str());
        if (err == ESP_OK) {
            err = nvs_set_u8(handle, "tapeType", lastMedia.tape->tapeType);
        }
    }
    if (err == ESP_OK && lastMedia.latest) {
        err = nvs_set_u8(handle, "latest", *lastMedia.latest == printer::Printer::Tape ? kLatestTape : kLatestLabel);
    }
    if (err == ESP_OK) {
        err = nvs_commit(handle);
    }
    if (err != ESP_OK) {
        ESP_LOGE(kTag, "saving failed: %s", esp_err_to_name(err));
    }
    nvs_close(handle);
}
