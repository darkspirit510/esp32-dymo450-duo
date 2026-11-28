#include "NetifNetworkInfo.h"

#include <cstdio>
#include <cstring>

#include "esp_mac.h"
#include "esp_netif.h"
#include "esp_wifi.h"

http::NetworkInfo NetifNetworkInfo::read() {
    http::NetworkInfo info;
    info.hostname = kDefaultHostname;

    esp_netif_t* station = esp_netif_get_handle_from_ifkey("WIFI_STA_DEF");
    if (station != nullptr) {
        const char* hostname = nullptr;
        if (esp_netif_get_hostname(station, &hostname) == ESP_OK && hostname != nullptr) {
            info.hostname = hostname;
        }
        esp_netif_ip_info_t ip{};
        if (esp_netif_get_ip_info(station, &ip) == ESP_OK && ip.ip.addr != 0) {
            char text[16];
            esp_ip4addr_ntoa(&ip.ip, text, sizeof(text));
            info.ip = text;
        }
    }

    wifi_ap_record_t ap{};
    if (esp_wifi_sta_get_ap_info(&ap) == ESP_OK) {
        const auto* ssid = reinterpret_cast<const char*>(ap.ssid);
        info.ssid = std::string(ssid, strnlen(ssid, sizeof(ap.ssid)));
        info.rssi = ap.rssi;
    }

    uint8_t mac[6] = {};
    if (esp_read_mac(mac, ESP_MAC_WIFI_STA) == ESP_OK) {
        char text[18];
        std::snprintf(text, sizeof(text), "%02x:%02x:%02x:%02x:%02x:%02x", mac[0], mac[1], mac[2], mac[3], mac[4],
                      mac[5]);
        info.mac = text;
    }
    return info;
}
