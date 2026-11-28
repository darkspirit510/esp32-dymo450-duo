#pragma once

#include <string>

#include "esp_err.h"
#include "settings/HostnameListener.h"

/// Announces `<hostname>.local` and the designer's `_http._tcp` service over mDNS. The mdns component enables
/// itself on the station and Setup mode access point netifs and re-announces after each reconnect.
class MdnsAnnouncer : public settings::HostnameListener {
public:
    esp_err_t start(const std::string& hostname);

    /// Re-announces under the new name without a reboot; the DHCP hostname follows at the next lease.
    void onHostnameChanged(const std::string& hostname) override;
};
