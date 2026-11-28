#pragma once

namespace http {

/// The Wi-Fi reset: clear the stored credentials and reboot into Setup mode. On the device it waits a moment
/// first, so the `202` of Forget Wi-Fi still reaches the browser.
class WifiReset {
public:
    virtual ~WifiReset() = default;

    virtual void request() = 0;
};

}  // namespace http
