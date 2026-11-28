#pragma once

#include <optional>
#include <string>

namespace settings {

/// Where the hostname persists: its own NVS namespace on the device, memory in tests.
class HostnameStore {
public:
    virtual ~HostnameStore() = default;

    /// What was stored, or nothing.
    virtual std::optional<std::string> load() = 0;
    virtual void save(const std::string& hostname) = 0;
};

}  // namespace settings
