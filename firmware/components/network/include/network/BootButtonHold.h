#pragma once

#include <cstdint>
#include <optional>

namespace network {

/// The Wi-Fi reset gesture on BOOT (GPIO0): held for 5 s after power-up. A hold that was already on at the
/// first sample began at reset (which enters download mode on a real reset), so it only counts once released.
class BootButtonHold {
public:
    static constexpr int64_t kHoldMs = 5000;

    /// One reading of the button, `pressed` being the pin low. True once, on the sample that completes a hold.
    bool sample(bool pressed, int64_t nowMs);

private:
    bool sampled_ = false;
    bool armed_ = false;
    bool fired_ = false;
    std::optional<int64_t> pressedSinceMs_;
};

}  // namespace network
