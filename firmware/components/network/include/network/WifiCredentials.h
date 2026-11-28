#pragma once

#include <string>

namespace network {

/// The home Wi-Fi as entered in the Setup portal. The password is never logged.
struct WifiCredentials {
    std::string ssid;
    /// Empty for an open network.
    std::string password;
};

}  // namespace network
