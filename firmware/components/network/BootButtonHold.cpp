#include "network/BootButtonHold.h"

namespace network {

bool BootButtonHold::sample(bool pressed, int64_t nowMs) {
    if (!sampled_) {
        sampled_ = true;
        armed_ = !pressed;
    }
    if (!pressed) {
        armed_ = true;
        fired_ = false;
        pressedSinceMs_.reset();
        return false;
    }
    if (!armed_ || fired_) {
        return false;
    }
    if (!pressedSinceMs_) {
        pressedSinceMs_ = nowMs;
    }
    if (nowMs - *pressedSinceMs_ >= kHoldMs) {
        fired_ = true;
        return true;
    }
    return false;
}

}  // namespace network
