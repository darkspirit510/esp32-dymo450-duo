#pragma once

#include <mutex>
#include <optional>
#include <string>
#include <string_view>

#include "settings/NtpServerListener.h"
#include "settings/NtpServerStore.h"

namespace settings {

/// The NTP server, a Device setting: "" (automatic) until one is saved. Survives Forget Wi-Fi and the Wi-Fi
/// reset. The HTTP server writes it and SNTP reads it from their own tasks, so every call takes a mutex.
class NtpServerSetting {
public:
    /// The last resort when neither the setting nor DHCP option 42 names a server.
    static constexpr const char* kFallback = "pool.ntp.org";

    /// Loads what is stored; a stored value that is no hostname or IPv4 address counts as automatic.
    explicit NtpServerSetting(
        NtpServerStore& store
    );

    /// "" (automatic), a hostname (dot-separated DNS labels, letters in either case, at most 253 characters)
    /// or a dotted-quad IPv4 address. An all-numeric name must be a whole IPv4 address.
    static bool isValid(std::string_view server);

    /// The stored field; "" is automatic.
    std::string configured() const;
    /// The server SNTP uses: the setting, else the one DHCP option 42 gave, else pool.ntp.org.
    std::string serverInUse(const std::optional<std::string>& dhcpServer) const;
    /// Saves a valid server ("" for automatic) and tells the listener; false, with nothing changed, otherwise.
    bool set(const std::string& server);
    void setListener(NtpServerListener* listener);

private:
    NtpServerStore& store_;
    NtpServerListener* listener_ = nullptr;
    std::string configured_;
    mutable std::mutex mutex_;
};

}  // namespace settings
