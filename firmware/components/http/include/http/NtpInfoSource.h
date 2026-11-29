#pragma once

#include <optional>
#include <string>

namespace http {

/// What SNTP is doing when `GET /api/device` asks: esp_netif_sntp and lwIP on the device.
class NtpInfoSource {
public:
    virtual ~NtpInfoSource() = default;

    /// The server SNTP uses; nothing while SNTP isn't running.
    virtual std::optional<std::string> serverInUse() = 0;
};

}  // namespace http
