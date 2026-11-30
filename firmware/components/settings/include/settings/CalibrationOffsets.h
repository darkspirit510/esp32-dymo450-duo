#pragma once

#include <map>
#include <string>

#include "printer/CalibrationOffset.h"

namespace settings {

/// The Calibration offset of every calibrated Media, by slug. A Media at 0/0 has no entry.
using CalibrationOffsets = std::map<std::string, printer::CalibrationOffset>;

}  // namespace settings
