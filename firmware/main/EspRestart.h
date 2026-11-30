#pragma once

#include "esp_timer.h"
#include "ota/Restart.h"

/// esp_restart() one second later, so the reply to the upload still goes out.
class EspRestart : public ota::Restart {
public:
    void request() override;

private:
    static void restart(void*);

    esp_timer_handle_t timer_ = nullptr;
};
