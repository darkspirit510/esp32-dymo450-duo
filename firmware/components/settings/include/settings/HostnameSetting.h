#pragma once

#include <mutex>
#include <string>
#include <string_view>

#include "settings/HostnameListener.h"
#include "settings/HostnameStore.h"

namespace settings {

/// The hostname, a Device setting: `dymo` until one is saved. Survives Forget Wi-Fi and the Wi-Fi reset.
/// The HTTP server and the Setup portal read and write it from their own tasks, so every call takes a mutex.
class HostnameSetting {
public:
    static constexpr const char* kDefault = "dymo";

    /// Loads what is stored; a stored value that is no DNS label counts as nothing stored.
    explicit HostnameSetting(
        HostnameStore& store
    );

    /// A DNS label: `a–z`, `0–9` and `-`, 1 to 63 characters, no leading or trailing `-`.
    static bool isValid(std::string_view hostname);

    std::string current() const;
    /// Saves and announces a valid hostname; false, with nothing changed, for anything else.
    bool set(const std::string& hostname);
    void setListener(HostnameListener* listener);

private:
    HostnameStore& store_;
    HostnameListener* listener_ = nullptr;
    std::string current_;
    mutable std::mutex mutex_;
};

}  // namespace settings
