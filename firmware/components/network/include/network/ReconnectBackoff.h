#pragma once

#include <cstdint>

namespace network {

/// How long to wait before the next try at the stored network after the station lost it: 1 s, doubling up
/// to 1 min, forever. There is no give-up: a lost network never sends the device back to Setup mode.
class ReconnectBackoff {
public:
    static constexpr uint32_t kFirstMs = 1000;
    static constexpr uint32_t kMaxMs = 60000;

    /// The wait before this try; each call counts as one more failed try.
    uint32_t nextDelayMs();
    /// The station got an IP: the next loss starts at 1 s again.
    void reset();

private:
    uint32_t nextMs_ = kFirstMs;
};

}  // namespace network
