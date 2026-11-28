#pragma once

#include "WifiManager.h"
#include "esp_err.h"
#include "network/BootButtonHold.h"
#include "printer/Clock.h"

/// Reads BOOT (GPIO0) as an input every 50 ms after boot; a 5 s hold is the Wi-Fi reset.
class BootButtonWatch {
public:
    BootButtonWatch(
        WifiManager& wifi,
        const printer::Clock& clock
    );

    esp_err_t start();

private:
    static void run(void* self);

    WifiManager& wifi_;
    const printer::Clock& clock_;
    network::BootButtonHold hold_;
};
