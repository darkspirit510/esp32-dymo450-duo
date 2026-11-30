#pragma once

namespace ota {

/// The printer core's `busy`: an update may start only while no job waits or runs, and holds `busy` until it ends.
class UpdateGate {
public:
    virtual ~UpdateGate() = default;

    /// False while a job waits or runs, or another update holds it.
    virtual bool tryHold() = 0;
    virtual void release() = 0;
};

}  // namespace ota
