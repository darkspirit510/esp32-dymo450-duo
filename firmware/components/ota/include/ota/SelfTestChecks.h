#pragma once

namespace ota {

/// What a new app must have up before it is marked valid.
struct SelfTestChecks {
    bool httpdRunning = false;
    /// The USB host stack, installed; no printer is needed.
    bool usbHostInstalled = false;
    bool stationIp = false;
};

}  // namespace ota
