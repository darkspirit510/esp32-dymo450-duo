#include "SntpClient.h"

#include "esp_log.h"
#include "esp_netif_sntp.h"
#include "esp_sntp.h"
#include "lwip/ip_addr.h"

namespace {

constexpr const char* kTag = "sntp";

SntpClient* instance = nullptr;

}  // namespace

SntpClient::SntpClient(
    settings::NtpServerSetting& setting,
    device_clock::DeviceClock& clock
)
    : setting_(setting), clock_(clock) {
    instance = this;
}

esp_err_t SntpClient::start() {
    const std::lock_guard<std::mutex> lock(mutex_);
    return startLocked();
}

void SntpClient::onNtpServerChanged(const std::string&) {
    const std::lock_guard<std::mutex> lock(mutex_);
    if (running_) {
        esp_netif_sntp_deinit();
        running_ = false;
    }
    const esp_err_t err = startLocked();
    if (err != ESP_OK) {
        ESP_LOGE(kTag, "restarting SNTP failed: %s", esp_err_to_name(err));
    }
}

std::optional<std::string> SntpClient::serverInUse() {
    const std::lock_guard<std::mutex> lock(mutex_);
    if (!running_) {
        return std::nullopt;
    }
    // In automatic mode DHCP option 42 lands at index 0 as an address, pool.ntp.org stays at index 1.
    std::optional<std::string> dhcpServer;
    if (setting_.configured().empty() && esp_sntp_getservername(0) == nullptr) {
        const ip_addr_t* address = esp_sntp_getserver(0);
        if (address != nullptr && !ip_addr_isany(address)) {
            dhcpServer = ipaddr_ntoa(address);
        }
    }
    return setting_.serverInUse(dhcpServer);
}

void SntpClient::onSync(struct timeval* time) {
    if (instance == nullptr || time == nullptr) {
        return;
    }
    instance->clock_.ntpTime(static_cast<int64_t>(time->tv_sec) * 1000 + time->tv_usec / 1000);
    ESP_LOGI(kTag, "time synced");
}

esp_err_t SntpClient::startLocked() {
    const std::string configured = setting_.configured();
    server_ = configured.empty() ? settings::NtpServerSetting::kFallback : configured;
    esp_sntp_config_t config = ESP_NETIF_SNTP_DEFAULT_CONFIG(server_.c_str());
    config.smooth_sync = true;
    config.sync_cb = &SntpClient::onSync;
    if (configured.empty()) {
        // DHCP option 42 first; pool.ntp.org moves to index 1 after each new IP.
        config.server_from_dhcp = true;
        config.renew_servers_after_new_IP = true;
        config.index_of_first_server = 1;
        config.ip_event_to_renew = IP_EVENT_STA_GOT_IP;
    }
    const esp_err_t err = esp_netif_sntp_init(&config);
    running_ = err == ESP_OK;
    if (running_) {
        ESP_LOGI(kTag, "SNTP started with %s", configured.empty() ? "DHCP, else pool.ntp.org" : server_.c_str());
    }
    return err;
}
