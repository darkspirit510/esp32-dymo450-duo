#include "network/ReconnectBackoff.h"

#include <algorithm>

namespace network {

uint32_t ReconnectBackoff::nextDelayMs() {
    const uint32_t delay = nextMs_;
    nextMs_ = std::min(kMaxMs, nextMs_ * 2);
    return delay;
}

void ReconnectBackoff::reset() {
    nextMs_ = kFirstMs;
}

}  // namespace network
