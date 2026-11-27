#pragma once

#include <cstdint>
#include <string>
#include <vector>

#include "printer/Printer.h"

namespace printer {

/// One accepted `POST /api/print`: packed 1-bit rows plus what the encoder needs to wrap them.
/// Row 0 is fed first; within a row bit 7 of byte 0 is the leftmost dot; 1 = black.
struct PrintRequest {
    Printer printer = Printer::Tape;
    /// The Media slug, e.g. `tape-12`.
    std::string media;
    uint8_t bytesPerRow = 0;
    uint32_t rows = 0;
    uint8_t copies = 1;
    /// Tape only: the Tape type's `ESC C` code.
    uint8_t tapeType = 0;
    /// Label only: the label length in dot lines for `ESC L`.
    uint16_t pageLength = 0;
    /// `bytesPerRow × rows` bytes. Large, so it lands in PSRAM (CONFIG_SPIRAM_USE_MALLOC).
    std::vector<uint8_t> raster;
};

}  // namespace printer
