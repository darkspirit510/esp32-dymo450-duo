#pragma once

#include <atomic>
#include <mutex>
#include <optional>
#include <string>
#include <vector>

#include "esp_err.h"
#include "esp_event.h"
#include "esp_timer.h"
#include "http/WifiReset.h"
#include "network/CredentialStore.h"
#include "network/ReconnectBackoff.h"
#include "network/SetupPortal.h"
#include "network/SetupStation.h"

/// esp_wifi glue. Two modes:
/// - Station: joins the stored network and, when it is lost, retries forever with back-off. It never falls back
///   to Setup mode.
/// - Setup: scans once in station mode, then opens the open `DYMO-Setup-XXXX` access point next to the station
///   for the Setup portal's joins. A join that works saves the credentials; `finishSetup` closes the access point.
/// The driver keeps its configuration in RAM; the credentials persist in the CredentialStore only.
class WifiManager : public network::SetupStation, public http::WifiReset {
public:
    explicit WifiManager(
        network::CredentialStore& credentials
    );

    /// Creates the netifs, starts the driver's event handling; call once before anything else.
    esp_err_t init();

    /// Station mode: join `credentials` now and keep at it.
    esp_err_t joinStored(const network::WifiCredentials& credentials);

    /// Setup mode, step one: the radio up in station mode for the scan before the access point.
    esp_err_t startSetupScan();
    /// Setup mode, step two: the access point next to the station, handing out the portal as DHCP option 114.
    esp_err_t startAccessPoint(const std::string& name, network::SetupPortal& portal);
    /// Closes the access point; the joined station carries on in Station mode.
    void finishSetup();

    /// Clears the credentials and reboots into Setup mode, right now.
    [[noreturn]] void resetNow();

    // SetupStation
    std::vector<network::ScannedNetwork> scan() override;
    void connect(const network::WifiCredentials& credentials) override;

    // WifiReset: resetNow() a moment from now, so the reply that asked for it is sent first.
    void request() override;

private:
    enum class Mode { Idle, Station, Setup };

    static void onEvent(void* self, esp_event_base_t base, int32_t id, void* data);
    static void onRetryTimer(void* self);
    static void onResetTimer(void* self);
    void onDisconnected(uint8_t reason);
    void onGotIp(const std::string& ip);

    network::CredentialStore& credentials_;
    network::ReconnectBackoff backoff_;
    std::atomic<Mode> mode_ = Mode::Idle;
    esp_timer_handle_t retryTimer_ = nullptr;
    esp_timer_handle_t resetTimer_ = nullptr;

    /// Setup mode's join in progress; guarded by `mutex_`.
    std::mutex mutex_;
    network::SetupPortal* portal_ = nullptr;
    std::optional<network::WifiCredentials> joining_;
    int joinTries_ = 0;
};
