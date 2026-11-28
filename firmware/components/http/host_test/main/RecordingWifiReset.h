#pragma once

#include "http/WifiReset.h"

/// Counts the Wi-Fi resets asked for instead of rebooting.
class RecordingWifiReset : public http::WifiReset {
public:
    void request() override {
        requests++;
    }

    int requests = 0;
};
