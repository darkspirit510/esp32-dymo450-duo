#pragma once

#include <cstdint>

namespace diagnostics {

/// What a read of the Device log reports besides the entries.
struct LogPage {
    /// The newest line's sequence number (0 before the first): the `after` for the next read.
    uint32_t next = 0;
    /// How many lines after the reader's `after` were dropped before it read them.
    uint32_t dropped = 0;
};

}  // namespace diagnostics
