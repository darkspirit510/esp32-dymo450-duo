#pragma once

#include <cstdint>
#include <span>
#include <vector>

#include "printer/CalibrationOffset.h"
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
/// The Calibration offset is applied here, not in the browser raster:
/// - across, each row moves by whole dots. The row sent widens by whole bytes to keep the moved dots (on tape
///   `ESC B` moves with it) and is clipped silently at the head edges, dot 0 and dot 672 / 128;
/// - along, paper only, blank leading rows are added (positive, clipping as many at the end) or leading rows
///   dropped (negative).
class DymoEncoder {
public:
    static constexpr uint8_t kLabelHeadBytes = 84;  // 672 dots at 300 dpi
    static constexpr uint8_t kTapeHeadBytes = 16;   // 128 dots at 180 dpi
    /// An asymmetric `F` printed upright and in the right corner on the real 450 Duo.
    static constexpr RowOrder kLabelRowOrder = RowOrder::AsSent;
    /// An asymmetric `F` printed as previewed on 12 mm tape on the real 450 Duo.
    static constexpr RowOrder kTapeRowOrder = RowOrder::AsSent;
    /// The real 450 Duo prints a tape's content about 7.1 mm (50 rows at 180 dpi) further along than sent,
    /// with the length unchanged. Each tape copy drops up to this many blank leading rows and appends as many
    /// blank rows, so the cut tape matches the preview. Never drops a row with ink.
    static constexpr uint32_t kTapeLeadShiftRows = 50;

    explicit DymoEncoder(
        RowOrder labelOrder = kLabelRowOrder,
        RowOrder tapeOrder = kTapeRowOrder,
        uint32_t tapeLeadShiftRows = kTapeLeadShiftRows
    );

    /// One whole copy of `request`, moved by `offset`, ready for the printer's bulk OUT.
    std::vector<uint8_t> encodeCopy(const PrintRequest& request, CalibrationOffset offset = {}) const;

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
    /// Writes `row`'s dots `by` dots further into `into` (cleared first); dots outside `into` are dropped.
    static void moveDots(std::span<const uint8_t> row, int32_t by, std::vector<uint8_t>& into);

    RowOrder labelOrder_;
    RowOrder tapeOrder_;
    uint32_t tapeLeadShiftRows_;
};

}  // namespace printer
