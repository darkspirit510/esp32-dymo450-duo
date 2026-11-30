#pragma once

#include <cstdint>
#include <span>
#include <vector>

#include "settings/CalibrationOffsets.h"

namespace settings {

/// The Calibration offsets as one NVS blob, since a slug can be longer than an NVS key (15 characters).
/// Layout: version 1, then per Media its slug length, the slug, and `across` and `along` as signed bytes.
class CalibrationBlob {
public:
    static std::vector<uint8_t> encode(const CalibrationOffsets& offsets);
    /// Nothing for an empty, cut-short or unknown blob: the device then runs uncalibrated.
    static CalibrationOffsets decode(std::span<const uint8_t> blob);
};

}  // namespace settings
