#include "NvsHostnameStore.h"

#include "esp_log.h"
#include "nvs.h"

namespace {

constexpr const char* kTag = "hostname";
constexpr const char* kNamespace = "device";
constexpr const char* kKey = "hostname";
/// A DNS label is at most 63 characters; one more for the terminator.
constexpr size_t kMaxValue = 64;

}  // namespace

std::optional<std::string> NvsHostnameStore::load() {
    nvs_handle_t handle = 0;
    if (nvs_open(kNamespace, NVS_READONLY, &handle) != ESP_OK) {
        return std::nullopt;
    }
    char value[kMaxValue] = {};
    size_t length = sizeof(value);
    const esp_err_t err = nvs_get_str(handle, kKey, value, &length);
    nvs_close(handle);
    if (err != ESP_OK) {
        return std::nullopt;
    }
    return std::string(value);
}

void NvsHostnameStore::save(const std::string& hostname) {
    nvs_handle_t handle = 0;
    esp_err_t err = nvs_open(kNamespace, NVS_READWRITE, &handle);
    if (err != ESP_OK) {
        ESP_LOGE(kTag, "nvs_open failed: %s", esp_err_to_name(err));
        return;
    }
    err = nvs_set_str(handle, kKey, hostname.c_str());
    if (err == ESP_OK) {
        err = nvs_commit(handle);
    }
    if (err != ESP_OK) {
        ESP_LOGE(kTag, "saving failed: %s", esp_err_to_name(err));
    }
    nvs_close(handle);
}
