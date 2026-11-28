#include "WifiManager.h"

#include <algorithm>
#include <cstring>

#include "esp_log.h"
#include "esp_netif.h"
#include "esp_system.h"
#include "esp_wifi.h"

namespace {

constexpr const char* kTag = "wifi";
/// How many times a Setup portal join is tried before the portal says it failed.
constexpr int kSetupTries = 4;
/// The most scan results kept; the portal lists them deduplicated.
constexpr uint16_t kMaxScanResults = 30;
/// Time for the Forget Wi-Fi reply to leave before the reboot.
constexpr uint64_t kResetDelayUs = 1000 * 1000;

wifi_config_t stationConfig(const network::WifiCredentials& credentials) {
    wifi_config_t config{};
    std::memcpy(config.sta.ssid, credentials.ssid.data(), std::min(credentials.ssid.size(), sizeof(config.sta.ssid)));
    std::memcpy(config.sta.password, credentials.password.data(),
                std::min(credentials.password.size(), sizeof(config.sta.password)));
    // Every channel, then the strongest access point: hidden SSIDs and mesh networks are found too.
    config.sta.scan_method = WIFI_ALL_CHANNEL_SCAN;
    config.sta.sort_method = WIFI_CONNECT_AP_BY_SIGNAL;
    return config;
}

}  // namespace

WifiManager::WifiManager(
    network::CredentialStore& credentials,
    const printer::Clock& clock
)
    : credentials_(credentials), clock_(clock) {}

esp_err_t WifiManager::init() {
    esp_netif_create_default_wifi_sta();
    esp_netif_create_default_wifi_ap();
    const wifi_init_config_t config = WIFI_INIT_CONFIG_DEFAULT();
    esp_err_t err = esp_wifi_init(&config);
    if (err != ESP_OK) {
        return err;
    }
    // Credentials live in their own NVS namespace, so Forget Wi-Fi clears exactly them.
    ESP_ERROR_CHECK(esp_wifi_set_storage(WIFI_STORAGE_RAM));
    ESP_ERROR_CHECK(esp_event_handler_register(WIFI_EVENT, ESP_EVENT_ANY_ID, &WifiManager::onEvent, this));
    ESP_ERROR_CHECK(esp_event_handler_register(IP_EVENT, IP_EVENT_STA_GOT_IP, &WifiManager::onEvent, this));

    const esp_timer_create_args_t retry{.callback = &WifiManager::onRetryTimer,
                                        .arg = this,
                                        .dispatch_method = ESP_TIMER_TASK,
                                        .name = "wifi_retry",
                                        .skip_unhandled_events = true};
    ESP_ERROR_CHECK(esp_timer_create(&retry, &retryTimer_));
    const esp_timer_create_args_t reset{.callback = &WifiManager::onResetTimer,
                                        .arg = this,
                                        .dispatch_method = ESP_TIMER_TASK,
                                        .name = "wifi_reset",
                                        .skip_unhandled_events = true};
    ESP_ERROR_CHECK(esp_timer_create(&reset, &resetTimer_));
    return ESP_OK;
}

esp_err_t WifiManager::joinStored(const network::WifiCredentials& credentials) {
    mode_ = Mode::Station;
    ESP_LOGI(kTag, "joining \"%s\"", credentials.ssid.c_str());
    wifi_config_t config = stationConfig(credentials);
    esp_err_t err = esp_wifi_set_mode(WIFI_MODE_STA);
    if (err == ESP_OK) {
        err = esp_wifi_set_config(WIFI_IF_STA, &config);
    }
    if (err == ESP_OK) {
        // WIFI_EVENT_STA_START then connects.
        err = esp_wifi_start();
    }
    return err;
}

esp_err_t WifiManager::startSetupScan() {
    mode_ = Mode::Setup;
    esp_err_t err = esp_wifi_set_mode(WIFI_MODE_STA);
    if (err == ESP_OK) {
        err = esp_wifi_start();
    }
    return err;
}

esp_err_t WifiManager::startAccessPoint(const std::string& name, network::SetupPortal& portal) {
    {
        const std::lock_guard<std::mutex> lock(mutex_);
        portal_ = &portal;
    }
    wifi_config_t config{};
    std::memcpy(config.ap.ssid, name.data(), std::min(name.size(), sizeof(config.ap.ssid)));
    config.ap.ssid_len = static_cast<uint8_t>(std::min(name.size(), sizeof(config.ap.ssid)));
    {
        const std::lock_guard<std::mutex> lock(mutex_);
        config.ap.channel = bestChannel_;
    }
    config.ap.authmode = WIFI_AUTH_OPEN;
    config.ap.max_connection = 4;
    esp_err_t err = esp_wifi_set_mode(WIFI_MODE_APSTA);
    if (err == ESP_OK) {
        err = esp_wifi_set_config(WIFI_IF_AP, &config);
    }
    if (err != ESP_OK) {
        return err;
    }

    esp_netif_t* ap = esp_netif_get_handle_from_ifkey("WIFI_AP_DEF");
    if (ap != nullptr) {
        // DHCP option 114 points phones at the portal, next to the DNS catch-all.
        esp_netif_dhcps_stop(ap);
        // esp_netif keeps only the pointer: the URL is a string literal.
        const char* url = network::SetupPortal::kPortalUrl;
        esp_netif_dhcps_option(ap, ESP_NETIF_OP_SET, ESP_NETIF_CAPTIVEPORTAL_URI, const_cast<char*>(url),
                               std::strlen(url));
        esp_netif_dhcps_start(ap);
    }
    ESP_LOGI(kTag, "Setup mode: access point %s is open on channel %u", name.c_str(), config.ap.channel);
    return ESP_OK;
}

void WifiManager::finishSetup() {
    {
        const std::lock_guard<std::mutex> lock(mutex_);
        portal_ = nullptr;
        joining_.reset();
    }
    mode_ = Mode::Station;
    backoff_.reset();
    ESP_LOGI(kTag, "Setup mode done: access point closed");
    esp_wifi_set_mode(WIFI_MODE_STA);
    // A drop during the grace was not retried (Setup mode only retries a join): start Station mode's retries.
    wifi_ap_record_t ap{};
    if (esp_wifi_sta_get_ap_info(&ap) != ESP_OK) {
        esp_wifi_connect();
    }
}

void WifiManager::resetNow() {
    ESP_LOGW(kTag, "Wi-Fi reset: forgetting the network, rebooting into Setup mode");
    credentials_.clear();
    esp_restart();
}

std::optional<std::vector<network::ScannedNetwork>> WifiManager::scan() {
    const esp_err_t err = esp_wifi_scan_start(nullptr, true);
    if (err != ESP_OK) {
        ESP_LOGW(kTag, "scan failed: %s", esp_err_to_name(err));
        return std::nullopt;
    }
    uint16_t count = kMaxScanResults;
    std::vector<wifi_ap_record_t> records(count);
    if (esp_wifi_scan_get_ap_records(&count, records.data()) != ESP_OK) {
        return std::nullopt;
    }
    std::vector<network::ScannedNetwork> networks;
    int8_t best = INT8_MIN;
    for (uint16_t i = 0; i < count; i++) {
        if (records[i].rssi > best) {
            best = records[i].rssi;
            const std::lock_guard<std::mutex> lock(mutex_);
            bestChannel_ = records[i].primary;
        }
        const auto* ssid = reinterpret_cast<const char*>(records[i].ssid);
        networks.push_back({std::string(ssid, strnlen(ssid, sizeof(records[i].ssid))), records[i].rssi,
                            records[i].authmode != WIFI_AUTH_OPEN});
    }
    return networks;
}

void WifiManager::connect(const network::WifiCredentials& credentials) {
    {
        const std::lock_guard<std::mutex> lock(mutex_);
        joining_ = credentials;
        joinTries_ = 1;
    }
    // Drops an earlier join still in progress; its disconnect comes back as ASSOC_LEAVE, which is no try.
    esp_wifi_disconnect();
    wifi_config_t config = stationConfig(credentials);
    esp_wifi_set_config(WIFI_IF_STA, &config);
    esp_wifi_connect();
}

void WifiManager::request() {
    esp_timer_start_once(resetTimer_, kResetDelayUs);
}

void WifiManager::onEvent(void* self, esp_event_base_t base, int32_t id, void* data) {
    auto* manager = static_cast<WifiManager*>(self);
    if (base == WIFI_EVENT && id == WIFI_EVENT_STA_START) {
        if (manager->mode_ == Mode::Station) {
            esp_wifi_connect();
        }
    } else if (base == WIFI_EVENT && id == WIFI_EVENT_STA_DISCONNECTED) {
        manager->onDisconnected(static_cast<wifi_event_sta_disconnected_t*>(data)->reason);
    } else if (base == IP_EVENT && id == IP_EVENT_STA_GOT_IP) {
        char ip[16];
        esp_ip4addr_ntoa(&static_cast<ip_event_got_ip_t*>(data)->ip_info.ip, ip, sizeof(ip));
        manager->onGotIp(ip);
    }
}

void WifiManager::onDisconnected(uint8_t reason) {
    if (mode_ == Mode::Station) {
        const uint32_t delayMs = backoff_.nextDelayMs();
        ESP_LOGW(kTag, "station lost the network (reason %u), retrying in %u ms", reason,
                 static_cast<unsigned>(delayMs));
        esp_timer_stop(retryTimer_);
        esp_timer_start_once(retryTimer_, static_cast<uint64_t>(delayMs) * 1000);
        return;
    }
    const std::lock_guard<std::mutex> lock(mutex_);
    if (!joining_ || reason == WIFI_REASON_ASSOC_LEAVE) {
        return;
    }
    if (joinTries_ < kSetupTries) {
        joinTries_++;
        ESP_LOGW(kTag, "join failed (reason %u), try %d", reason, joinTries_);
        esp_wifi_connect();
        return;
    }
    joining_.reset();
    if (portal_ != nullptr) {
        portal_->onConnectFailed();
    }
}

void WifiManager::onGotIp(const std::string& ip) {
    if (mode_ == Mode::Station) {
        backoff_.reset();
        ESP_LOGI(kTag, "station up as %s", ip.c_str());
        return;
    }
    const std::lock_guard<std::mutex> lock(mutex_);
    if (!joining_) {
        return;
    }
    credentials_.save(*joining_);
    joining_.reset();
    if (portal_ != nullptr) {
        portal_->onConnected(ip, clock_.nowMs());
    }
}

void WifiManager::onRetryTimer(void*) {
    esp_wifi_connect();
}

void WifiManager::onResetTimer(void* self) {
    static_cast<WifiManager*>(self)->resetNow();
}
