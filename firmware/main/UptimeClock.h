#pragma once

#include <cstdint>

#include "printer/Clock.h"

/// Milliseconds since boot from esp_timer.
class UptimeClock : public printer::Clock {
public:
    int64_t nowMs() const override;
};
