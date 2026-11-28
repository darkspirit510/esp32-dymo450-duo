#pragma once

#include <optional>
#include <vector>

#include "network/ScannedNetwork.h"
#include "network/WifiCredentials.h"

namespace network {

/// The radio as the Setup portal drives it: esp_wifi in AP+STA mode on the device.
class SetupStation {
public:
    virtual ~SetupStation() = default;

    /// Scans and waits for the result; nothing if the radio could not scan (e.g. busy joining). While the access
    /// point is up this may drop its clients for a moment.
    virtual std::optional<std::vector<ScannedNetwork>> scan() = 0;
    /// Starts joining; the outcome comes back as `SetupPortal::onConnected` or `onConnectFailed`.
    /// The credentials are kept only once the join worked.
    virtual void connect(const WifiCredentials& credentials) = 0;
};

}  // namespace network
