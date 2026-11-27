#pragma once

#include <cstdint>

#include "printer/Printer.h"

namespace printer {

/// Receives the raw `ESC A` reply bytes the session reads from a printer's bulk IN.
class StatusListener {
public:
    virtual ~StatusListener() = default;

    virtual void onStatusByte(Printer printer, uint8_t status) = 0;
};

}  // namespace printer
