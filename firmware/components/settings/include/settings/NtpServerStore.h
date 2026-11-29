#pragma once

#include <optional>
#include <string>

namespace settings {

/// Where the NTP server Device setting persists: NVS on the device, memory in tests.
class NtpServerStore {
public:
    virtual ~NtpServerStore() = default;

    /// What was stored ("" for automatic), or nothing.
    virtual std::optional<std::string> load() = 0;
    virtual void save(const std::string& server) = 0;
};

}  // namespace settings
