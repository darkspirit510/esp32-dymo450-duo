#pragma once

#include <mutex>
#include <optional>
#include <string>
#include <sys/time.h>

#include "device_clock/DeviceClock.h"
#include "esp_err.h"
#include "http/NtpInfoSource.h"
#include "settings/NtpServerListener.h"
#include "settings/NtpServerSetting.h"

/// SNTP through esp_netif_sntp (spec §15): the Settings server; else DHCP option 42; else pool.ntp.org.
/// IDF's default hourly resync with smooth adjustment. Each sync sets the Device clock. A changed NTP server
/// setting restarts it without a reboot. One SntpClient per device: IDF's sync callback has no context.
class SntpClient : public settings::NtpServerListener, public http::NtpInfoSource {
public:
    SntpClient(
        settings::NtpServerSetting& setting,
        device_clock::DeviceClock& clock
    );

    /// Before the station joins, so DHCP option 42 is asked for.
    esp_err_t start();

    // NtpServerListener
    void onNtpServerChanged(const std::string& server) override;
    // NtpInfoSource
    std::optional<std::string> serverInUse() override;

private:
    static void onSync(struct timeval* time);
    esp_err_t startLocked();

    settings::NtpServerSetting& setting_;
    device_clock::DeviceClock& clock_;
    /// lwIP keeps a pointer to the server name, so it lives here while SNTP runs.
    std::string server_;
    bool running_ = false;
    std::mutex mutex_;
};
