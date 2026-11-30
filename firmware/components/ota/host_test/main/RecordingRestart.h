#pragma once

#include "ota/Restart.h"

/// Counts restart requests instead of restarting.
class RecordingRestart : public ota::Restart {
public:
    void request() override {
        requests++;
    }

    int requests = 0;
};
