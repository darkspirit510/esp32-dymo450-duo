#pragma once

#include "settings/CalibrationOffsets.h"

namespace settings {

/// Where the Calibration offsets persist: their own NVS namespace on the device, memory in tests.
class CalibrationStore {
public:
    virtual ~CalibrationStore() = default;

    /// What was stored, or nothing.
    virtual CalibrationOffsets load() = 0;
    /// Replaces everything stored.
    virtual void save(const CalibrationOffsets& offsets) = 0;
};

}  // namespace settings
