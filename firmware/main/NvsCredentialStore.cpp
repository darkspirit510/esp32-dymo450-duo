#include "NvsCredentialStore.h"

#include <string>

#include "esp_log.h"
#include "nvs.h"

namespace {

constexpr const char* kTag = "credentials";
constexpr const char* kNamespace = "wifi";
/// An SSID is at most 32 bytes and a WPA key 64 characters; one more for the terminator.
constexpr size_t kMaxValue = 65;

std::optional<std::string> readString(nvs_handle_t handle, const char* key) {
    char value[kMaxValue] = {};
    size_t length = sizeof(value);
    if (nvs_get_str(handle, key, value, &length) != ESP_OK) {
        return std::nullopt;
    }
    return std::string(value);
}

}  // namespace

std::optional<network::WifiCredentials> NvsCredentialStore::load() {
    nvs_handle_t handle = 0;
    if (nvs_open(kNamespace, NVS_READONLY, &handle) != ESP_OK) {
        return std::nullopt;
    }
    auto ssid = readString(handle, "ssid");
    auto password = readString(handle, "password");
    nvs_close(handle);
    if (!ssid || ssid->empty()) {
        return std::nullopt;
    }
    return network::WifiCredentials{std::move(*ssid), password.value_or("")};
}

void NvsCredentialStore::save(const network::WifiCredentials& credentials) {
    nvs_handle_t handle = 0;
    esp_err_t err = nvs_open(kNamespace, NVS_READWRITE, &handle);
    if (err != ESP_OK) {
        ESP_LOGE(kTag, "nvs_open failed: %s", esp_err_to_name(err));
        return;
    }
    err = nvs_set_str(handle, "ssid", credentials.ssid.c_str());
    if (err == ESP_OK) {
        err = nvs_set_str(handle, "password", credentials.password.c_str());
    }
    if (err == ESP_OK) {
        err = nvs_commit(handle);
    }
    if (err != ESP_OK) {
        ESP_LOGE(kTag, "saving failed: %s", esp_err_to_name(err));
    } else {
        ESP_LOGI(kTag, "saved the credentials for \"%s\"", credentials.ssid.c_str());
    }
    nvs_close(handle);
}

void NvsCredentialStore::clear() {
    nvs_handle_t handle = 0;
    if (nvs_open(kNamespace, NVS_READWRITE, &handle) != ESP_OK) {
        return;
    }
    nvs_erase_all(handle);
    nvs_commit(handle);
    nvs_close(handle);
    ESP_LOGI(kTag, "credentials cleared");
}
