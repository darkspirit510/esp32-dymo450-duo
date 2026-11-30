#pragma once

namespace settings {

/// Why a Calibration offset was not saved.
enum class CalibrationRefusal {
    /// The slug is not `tape-…` or `paper-…`.
    UnknownMedia,
    /// Beyond ±3.0 mm in dots for the printer, or a non-zero `along` on tape.
    OutOfRange,
};

}  // namespace settings
