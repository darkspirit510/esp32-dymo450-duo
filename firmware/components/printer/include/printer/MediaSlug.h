#pragma once

#include <cstddef>
#include <optional>
#include <string_view>

#include "printer/Printer.h"

namespace printer {

/// The one rule for a Media slug, shared by the print API and the Calibration offsets. The ESP32 has no catalogue,
/// so this is all it can check; it keeps junk out of NVS and the `last.bin` file name.
class MediaSlug {
public:
    static constexpr size_t kMaxLength = 32;

    /// The printer of a well-formed slug: `tape-` (Tape printer) or `paper-` (Label printer) and at least one more
    /// character, only `a–z 0–9 -`, at most 32 characters. Nothing for anything else.
    static std::optional<Printer> printerOf(std::string_view slug);
};

}  // namespace printer
