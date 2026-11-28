#pragma once

#include <span>
#include <vector>

#include "network/ScannedNetwork.h"

namespace network {

/// What the Setup portal lists from a scan: each SSID once at its strongest signal, strongest first, hidden
/// networks left out ("Other network…" covers them).
class ScanList {
public:
    ScanList() = default;
    explicit ScanList(
        std::span<const ScannedNetwork> scanned
    );

    /// Signal bars, 1 to 4: −60 dBm and better is 4, −70 is 3, −80 is 2, anything weaker 1.
    static int bars(int8_t rssi);

    const std::vector<ScannedNetwork>& networks() const;

private:
    std::vector<ScannedNetwork> networks_;
};

}  // namespace network
