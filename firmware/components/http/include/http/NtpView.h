#pragma once

#include <cstdint>
#include <optional>
#include <string>

namespace http {

/// The `ntp` object of `GET /api/device`.
struct NtpView {
    /// The stored NTP server field; "" is automatic.
    std::string configured;
    /// The server SNTP picked; nothing while SNTP isn't running.
    std::optional<std::string> inUse;
    /// Nothing if NTP never synced this boot.
    std::optional<int64_t> lastSyncAgoS;
};

}  // namespace http
