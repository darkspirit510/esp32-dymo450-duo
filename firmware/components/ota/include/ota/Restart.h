#pragma once

namespace ota {

/// Restarts the device shortly, once the reply in flight is sent: esp_restart() on a timer on the device.
class Restart {
public:
    virtual ~Restart() = default;

    virtual void request() = 0;
};

}  // namespace ota
