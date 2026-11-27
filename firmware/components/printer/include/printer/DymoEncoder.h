#pragma once

#include <cstdint>
#include <span>
#include <vector>

#include "printer/PrintRequest.h"
#include "printer/Printer.h"
#include "printer/RowOrder.h"

namespace printer {

/// Wraps packed raster rows in the DYMO byte stream, one copy at a time.
///
/// Label copy: `ESC @`, `ESC D`, `ESC L`, rows, form feed.
/// Tape copy:  `ESC @`, `ESC C`, `ESC B` (centres the row on the head), `ESC D`, rows, cut.
/// Never the 156×`ESC` resync burst: it stops label `ESC A` from answering (driver rule 3).
///
/// Calibration offsets (a later slice) shift the rows here, in `encodeCopy`.
class DymoEncoder {
public:
    static constexpr uint8_t kLabelHeadBytes = 84;  // 672 dots at 300 dpi
    static constexpr uint8_t kTapeHeadBytes = 16;   // 128 dots at 180 dpi
    /// [Placeholder] Settled by the first hardware slice with the asymmetric Test pattern marker.
    static constexpr RowOrder kLabelRowOrder = RowOrder::AsSent;
    /// [Placeholder] Settled by the first hardware slice.
    static constexpr RowOrder kTapeRowOrder = RowOrder::AsSent;

    explicit DymoEncoder(
        RowOrder labelOrder = kLabelRowOrder,
        RowOrder tapeOrder = kTapeRowOrder
    );

    /// One whole copy of `request`, ready for the printer's bulk OUT.
    std::vector<uint8_t> encodeCopy(const PrintRequest& request) const;

    /// `ESC @`: reset.
    static void reset(std::vector<uint8_t>& out);
    /// `ESC D n`: bytes per row.
    static void bytesPerLine(std::vector<uint8_t>& out, uint8_t bytes);
    /// `ESC B n`: dot tab, in bytes from the head edge.
    static void dotTab(std::vector<uint8_t>& out, uint8_t bytes);
    /// `ESC L n1 n2`: label length in dot lines, MSB first.
    static void labelLength(std::vector<uint8_t>& out, uint16_t lines);
    /// `ESC C n`: Tape type (heat setting).
    static void tapeType(std::vector<uint8_t>& out, uint8_t code);
    /// `ESC E` on the label printer: feed to the tear bar.
    static void formFeed(std::vector<uint8_t>& out);
    /// `ESC E` on the tape printer: cut, sent at the end of every tape label.
    static void cut(std::vector<uint8_t>& out);
    /// `SYN` and the row's bytes in the printer's row order.
    void row(std::vector<uint8_t>& out, Printer printer, std::span<const uint8_t> bytes) const;

private:
    RowOrder labelOrder_;
    RowOrder tapeOrder_;
};

}  // namespace printer
