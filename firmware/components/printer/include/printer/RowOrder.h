#pragma once

namespace printer {

/// How a raster row's dots map onto the print head.
enum class RowOrder {
    /// Byte 0 first, bit 7 of each byte first: the browser's order.
    AsSent,
    /// The row reversed dot for dot: last byte first, each byte's bits reversed.
    Mirrored,
};

}  // namespace printer
