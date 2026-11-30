#pragma once

#include <map>
#include <string>

#include "printer/CalibrationLookup.h"

/// Calibration offsets a test sets by hand; counts the lookups.
class FixedCalibration : public printer::CalibrationLookup {
public:
    printer::CalibrationOffset offsetFor(const std::string& media) const override {
        lookups++;
        const auto found = offsets.find(media);
        return found == offsets.end() ? printer::CalibrationOffset{} : found->second;
    }

    std::map<std::string, printer::CalibrationOffset> offsets;
    mutable int lookups = 0;
};
