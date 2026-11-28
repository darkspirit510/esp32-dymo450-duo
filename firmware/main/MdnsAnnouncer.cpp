#include "MdnsAnnouncer.h"

#include "esp_log.h"
#include "esp_netif.h"
#include "mdns.h"

namespace {

constexpr const char* kTag = "mdns";
constexpr const char* kInstance = "DYMO Label Designer";

void setNetifHostname(const std::string& hostname) {
    esp_netif_t* station = esp_netif_get_handle_from_ifkey("WIFI_STA_DEF");
    if (station != nullptr) {
        esp_netif_set_hostname(station, hostname.c_str());
    }
}

}  // namespace

esp_err_t MdnsAnnouncer::start(const std::string& hostname) {
    esp_err_t err = mdns_init();
    if (err != ESP_OK) {
        ESP_LOGE(kTag, "mdns_init failed: %s", esp_err_to_name(err));
        return err;
    }
    err = mdns_hostname_set(hostname.c_str());
    if (err == ESP_OK) {
        err = mdns_instance_name_set(kInstance);
    }
    if (err == ESP_OK) {
        err = mdns_service_add(kInstance, "_http", "_tcp", 80, nullptr, 0);
    }
    if (err != ESP_OK) {
        ESP_LOGE(kTag, "mdns setup failed: %s", esp_err_to_name(err));
        return err;
    }
    setNetifHostname(hostname);
    ESP_LOGI(kTag, "announcing %s.local", hostname.c_str());
    return ESP_OK;
}

void MdnsAnnouncer::onHostnameChanged(const std::string& hostname) {
    const esp_err_t err = mdns_hostname_set(hostname.c_str());
    if (err != ESP_OK) {
        ESP_LOGE(kTag, "mdns_hostname_set failed: %s", esp_err_to_name(err));
        return;
    }
    setNetifHostname(hostname);
    ESP_LOGI(kTag, "announcing %s.local", hostname.c_str());
}
