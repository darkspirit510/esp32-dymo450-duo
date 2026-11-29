#include "NvsNtpServerStore.h"

#include "esp_log.h"
#include "nvs.h"

namespace {

constexpr const char* kTag = "ntp-server";
constexpr const char* kNamespace = "device";
constexpr const char* kKey = "ntpServer";
/// A hostname is at most 253 characters; one more for the terminator.
constexpr size_t kMaxValue = 254;

}  // namespace

std::optional<std::string> NvsNtpServerStore::load() {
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

void NvsNtpServerStore::save(const std::string& server) {
    nvs_handle_t handle = 0;
    esp_err_t err = nvs_open(kNamespace, NVS_READWRITE, &handle);
    if (err != ESP_OK) {
        ESP_LOGE(kTag, "nvs_open failed: %s", esp_err_to_name(err));
        return;
    }
    err = nvs_set_str(handle, kKey, server.c_str());
    if (err == ESP_OK) {
        err = nvs_commit(handle);
    }
    if (err != ESP_OK) {
        ESP_LOGE(kTag, "saving failed: %s", esp_err_to_name(err));
    }
    nvs_close(handle);
}
