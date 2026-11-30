#pragma once

#include <cstddef>
#include <optional>

#include "ota/OtaError.h"
#include "ota/OtaState.h"

namespace ota {

/// The running update, as `ota` in the status poll.
struct OtaProgress {
    OtaState state = OtaState::Idle;
    /// Bytes written so far, and the image size (0 while unknown).
    size_t done = 0;
    size_t total = 0;
    /// Why the last update this boot failed; cleared when the next one starts.
    std::optional<OtaError> error;
};

}  // namespace ota
