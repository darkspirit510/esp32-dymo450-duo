#pragma once

#include <cstdint>

namespace printer {

/// A Media's Calibration offset in whole dots of its printer (300 dpi paper, 180 dpi tape).
struct CalibrationOffset {
    /// Across the head; positive moves the print towards higher dots, the side the Test pattern marks "+".
    int16_t across = 0;
    /// Along the feed, paper only; positive adds blank leading rows, negative drops leading rows.
    int16_t along = 0;

    bool operator==(const CalibrationOffset&) const = default;
};

}  // namespace printer
