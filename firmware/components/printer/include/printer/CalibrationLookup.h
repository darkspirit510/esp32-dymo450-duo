#pragma once

#include <string>

#include "printer/CalibrationOffset.h"

namespace printer {

/// Where a job finds its Media's Calibration offset when it starts.
class CalibrationLookup {
public:
    virtual ~CalibrationLookup() = default;

    /// The offset stored for the Media slug; zero for one never calibrated.
    virtual CalibrationOffset offsetFor(const std::string& media) const = 0;
};

}  // namespace printer
