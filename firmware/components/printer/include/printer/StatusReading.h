#pragma once

#include <cstdint>

#include "printer/PrinterState.h"

namespace printer {

/// One decoded `ESC A` reply and when it arrived.
struct StatusReading {
    PrinterState state = PrinterState::NotChecked;
    int64_t atMs = 0;
};

}  // namespace printer
