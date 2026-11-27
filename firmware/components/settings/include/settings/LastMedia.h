#pragma once

#include <cstdint>
#include <optional>
#include <string>

#include "printer/Printer.h"

namespace settings {

/// Last printed Media (a Device setting): one entry per printer and which printer printed most recently.
/// Empty fields mean nothing was recorded for them.
struct LastMedia {
    struct Tape {
        std::string media;
        /// The Tape type's `ESC C` code.
        uint8_t tapeType = 0;
    };

    /// The Label printer's Media slug.
    std::optional<std::string> label;
    std::optional<Tape> tape;
    std::optional<printer::Printer> latest;
};

}  // namespace settings
