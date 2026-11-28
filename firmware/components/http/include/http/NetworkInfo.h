#pragma once

#include <cstdint>
#include <optional>
#include <string>

namespace http {

/// The station side of the network as `GET /api/device` reports it. Empty fields: not connected.
struct NetworkInfo {
    std::string hostname;
    std::optional<std::string> ip;
    std::optional<std::string> ssid;
    std::optional<int8_t> rssi;
    /// `aa:bb:cc:dd:ee:ff`, lowercase.
    std::string mac;
};

}  // namespace http
