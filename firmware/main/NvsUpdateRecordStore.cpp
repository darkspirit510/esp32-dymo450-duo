#include "NvsUpdateRecordStore.h"

#include <string>

#include "esp_log.h"
#include "nvs.h"

namespace {

constexpr const char* kTag = "ota";
constexpr const char* kNamespace = "ota";
constexpr const char* kVersionKey = "version";
constexpr const char* kPartitionKey = "partition";
/// esp_app_desc_t.version is 32 bytes; a partition label 16.
constexpr size_t kMaxValue = 33;

std::optional<std::string> readString(nvs_handle_t handle, const char* key) {
    char value[kMaxValue] = {};
    size_t length = sizeof(value);
    if (nvs_get_str(handle, key, value, &length) != ESP_OK) {
        return std::nullopt;
    }
    return std::string(value);
}

}  // namespace

std::optional<ota::UpdateRecord> NvsUpdateRecordStore::load() {
    nvs_handle_t handle = 0;
    if (nvs_open(kNamespace, NVS_READONLY, &handle) != ESP_OK) {
        return std::nullopt;
    }
    const auto version = readString(handle, kVersionKey);
    const auto partition = readString(handle, kPartitionKey);
    nvs_close(handle);
    if (!version || !partition) {
        return std::nullopt;
    }
    return ota::UpdateRecord{*version, *partition};
}

void NvsUpdateRecordStore::save(const ota::UpdateRecord& record) {
    nvs_handle_t handle = 0;
    esp_err_t err = nvs_open(kNamespace, NVS_READWRITE, &handle);
    if (err != ESP_OK) {
        ESP_LOGE(kTag, "nvs_open failed: %s", esp_err_to_name(err));
        return;
    }
    err = nvs_set_str(handle, kVersionKey, record.version.c_str());
    if (err == ESP_OK) {
        err = nvs_set_str(handle, kPartitionKey, record.partition.c_str());
    }
    if (err == ESP_OK) {
        err = nvs_commit(handle);
    }
    if (err != ESP_OK) {
        ESP_LOGE(kTag, "saving the update record failed: %s", esp_err_to_name(err));
    }
    nvs_close(handle);
}

void NvsUpdateRecordStore::clear() {
    nvs_handle_t handle = 0;
    if (nvs_open(kNamespace, NVS_READWRITE, &handle) != ESP_OK) {
        return;
    }
    nvs_erase_all(handle);
    nvs_commit(handle);
    nvs_close(handle);
}
