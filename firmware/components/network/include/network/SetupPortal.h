#pragma once

#include <array>
#include <cstdint>
#include <mutex>
#include <optional>
#include <string>
#include <string_view>

#include "network/PortalReply.h"
#include "network/ScanList.h"
#include "network/SetupStation.h"
#include "settings/HostnameSetting.h"

namespace network {

/// Setup mode's captive portal, free of esp_http_server: the form with the scan list, "Other network…",
/// Rescan and the optional hostname; the join; and the result page with `http://<hostname>.local` and the IP.
/// HTTP handlers and Wi-Fi events call in from different tasks, so every call takes the portal's mutex.
class SetupPortal {
public:
    /// The access point's address (esp_netif's default), which the DNS catch-all hands out for every name.
    static constexpr std::array<uint8_t, 4> kAddress = {192, 168, 4, 1};
    /// The portal itself, where any other page redirects and DHCP option 114 points.
    static constexpr const char* kPortalUrl = "http://192.168.4.1/";
    /// How long the access point stays up after the success page was shown, so the phone can read it.
    static constexpr int64_t kShownGraceMs = 10000;
    /// How long it stays up after the join when nobody fetches the success page.
    static constexpr int64_t kUnseenGraceMs = 60000;

    SetupPortal(
        SetupStation& station,
        settings::HostnameSetting& hostname
    );

    /// `DYMO-Setup-XXXX`, XXXX being the last two MAC bytes in hex.
    static std::string accessPointName(const std::array<uint8_t, 6>& mac);

    /// Scans for the form's list; the device does this once before the access point starts.
    void scan();

    /// `GET /`.
    PortalReply form() const;
    /// `POST /connect` with the form fields: starts the join and sends the browser to the result page.
    PortalReply submit(std::string_view body);
    /// `POST /rescan`: scans again and goes back to the form.
    PortalReply rescan();
    /// `GET /result`: connecting (refreshing), connected or failed.
    PortalReply result(int64_t nowMs);
    /// Any other request: the portal, so phones open their captive sheet.
    PortalReply elsewhere() const;

    void onConnected(const std::string& ip, int64_t nowMs);
    void onConnectFailed();
    /// True once the station joined and the success page had its time on screen.
    bool accessPointMayStop(int64_t nowMs) const;

private:
    enum class Join { None, Connecting, Connected, Failed };

    PortalReply formWith(std::string_view error, std::string_view ssid, std::string_view hostname) const;

    SetupStation& station_;
    settings::HostnameSetting& hostname_;
    ScanList networks_;
    Join join_ = Join::None;
    std::string joining_;
    /// The form's hostname, saved only once the join worked; empty keeps the current one.
    std::string pendingHostname_;
    std::string ip_;
    std::optional<int64_t> connectedAtMs_;
    std::optional<int64_t> shownAtMs_;
    mutable std::mutex mutex_;
};

}  // namespace network
