#pragma once

#include <cstdint>
#include <string>

namespace network {

/// One access point a Wi-Fi scan saw.
struct ScannedNetwork {
    /// Empty for a hidden network.
    std::string ssid;
    int8_t rssi = 0;
    /// Anything but an open network: the portal shows 🔒.
    bool secured = false;
};

}  // namespace network
