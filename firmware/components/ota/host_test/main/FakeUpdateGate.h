#pragma once

#include "ota/UpdateGate.h"

/// The printer core's busy flag: refuses while `jobRunning`, and records whether an update holds it.
class FakeUpdateGate : public ota::UpdateGate {
public:
    bool tryHold() override {
        if (jobRunning || held) {
            return false;
        }
        held = true;
        return true;
    }

    void release() override {
        held = false;
    }

    bool jobRunning = false;
    bool held = false;
};
