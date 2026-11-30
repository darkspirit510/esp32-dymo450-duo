#include "NvsCalibrationStore.h"

#include <cstdint>
#include <vector>

#include "esp_log.h"
#include "nvs.h"
#include "settings/CalibrationBlob.h"

namespace {

constexpr const char* kTag = "calibration";
constexpr const char* kNamespace = "calibration";
constexpr const char* kKey = "offsets";

}  // namespace

settings::CalibrationOffsets NvsCalibrationStore::load() {
    nvs_handle_t handle = 0;
    if (nvs_open(kNamespace, NVS_READONLY, &handle) != ESP_OK) {
        // Never calibrated on this device: the namespace doesn't exist.
        return {};
    }
    size_t length = 0;
    std::vector<uint8_t> blob;
    if (nvs_get_blob(handle, kKey, nullptr, &length) == ESP_OK) {
        blob.resize(length);
        if (nvs_get_blob(handle, kKey, blob.data(), &length) != ESP_OK) {
            blob.clear();
        }
    }
    nvs_close(handle);
    return settings::CalibrationBlob::decode(blob);
}

void NvsCalibrationStore::save(const settings::CalibrationOffsets& offsets) {
    nvs_handle_t handle = 0;
    esp_err_t err = nvs_open(kNamespace, NVS_READWRITE, &handle);
    if (err != ESP_OK) {
        ESP_LOGE(kTag, "nvs_open failed: %s", esp_err_to_name(err));
        return;
    }
    const std::vector<uint8_t> blob = settings::CalibrationBlob::encode(offsets);
    err = nvs_set_blob(handle, kKey, blob.data(), blob.size());
    if (err == ESP_OK) {
        err = nvs_commit(handle);
    }
    if (err != ESP_OK) {
        ESP_LOGE(kTag, "saving failed: %s", esp_err_to_name(err));
    }
    nvs_close(handle);
}
