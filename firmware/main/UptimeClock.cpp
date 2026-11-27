#include "UptimeClock.h"

#include "esp_timer.h"

int64_t UptimeClock::nowMs() const {
    return esp_timer_get_time() / 1000;
}
