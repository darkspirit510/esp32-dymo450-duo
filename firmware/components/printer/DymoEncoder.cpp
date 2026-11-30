#include "printer/DymoEncoder.h"

#include <algorithm>

namespace printer {

namespace {

constexpr uint8_t kEsc = 0x1b;
constexpr uint8_t kSyn = 0x16;

uint8_t reverseBits(uint8_t value) {
    uint8_t reversed = 0;
    for (int bit = 0; bit < 8; bit++) {
        reversed = static_cast<uint8_t>((reversed << 1) | ((value >> bit) & 1));
    }
    return reversed;
}

bool isBlank(std::span<const uint8_t> bytes) {
    for (uint8_t byte : bytes) {
        if (byte != 0) {
            return false;
        }
    }
    return true;
}

}  // namespace

DymoEncoder::DymoEncoder(
    RowOrder labelOrder,
    RowOrder tapeOrder,
    uint32_t tapeLeadShiftRows
)
    : labelOrder_(labelOrder), tapeOrder_(tapeOrder), tapeLeadShiftRows_(tapeLeadShiftRows) {}

std::vector<uint8_t> DymoEncoder::encodeCopy(const PrintRequest& request, CalibrationOffset offset) const {
    const bool tape = request.printer == Printer::Tape;
    const int32_t headDots = (tape ? kTapeHeadBytes : kLabelHeadBytes) * 8;
    // Head dots the rows were sent for; tape rows are centred on the head with ESC B.
    const int32_t sentStart = tape ? (kTapeHeadBytes - request.bytesPerRow) / 2 * 8 : 0;
    const int32_t sentEnd = sentStart + request.bytesPerRow * 8;
    const int32_t across = offset.across;
    // The whole bytes of the head that hold the moved dots; with no offset, exactly the dots sent.
    const int32_t windowStart = std::max<int32_t>(0, sentStart + std::min<int32_t>(0, across)) / 8 * 8;
    const int32_t windowEnd = std::min<int32_t>(headDots, (sentEnd + std::max<int32_t>(0, across) + 7) / 8 * 8);
    const auto windowBytes = static_cast<uint8_t>((windowEnd - windowStart) / 8);

    std::vector<uint8_t> out;
    out.reserve(16 + static_cast<size_t>(request.rows) * (1 + windowBytes));
    reset(out);
    if (tape) {
        tapeType(out, request.tapeType);
        dotTab(out, static_cast<uint8_t>(windowStart / 8));
        bytesPerLine(out, windowBytes);
    } else {
        bytesPerLine(out, windowBytes);
        labelLength(out, request.pageLength);
    }
    const std::span<const uint8_t> raster(request.raster);
    const auto rowAt = [&](uint32_t index) {
        return raster.subspan(static_cast<size_t>(index) * request.bytesPerRow, request.bytesPerRow);
    };
    uint32_t first = 0;
    uint32_t blankLead = 0;
    if (tape) {
        while (first < tapeLeadShiftRows_ && first < request.rows && isBlank(rowAt(first))) {
            first++;
        }
    } else if (offset.along > 0) {
        blankLead = std::min(request.rows, static_cast<uint32_t>(offset.along));
    } else {
        first = std::min(request.rows, static_cast<uint32_t>(-offset.along));
    }
    // A paper copy never grows: rows pushed past the imageable area they were drawn for are clipped.
    const uint32_t end = request.rows - blankLead;
    const std::vector<uint8_t> blank(windowBytes, 0);
    for (uint32_t index = 0; index < blankLead; index++) {
        row(out, request.printer, blank);
    }
    std::vector<uint8_t> moved(windowBytes, 0);
    for (uint32_t index = first; index < end; index++) {
        if (across == 0 && windowBytes == request.bytesPerRow) {
            row(out, request.printer, rowAt(index));
        } else {
            moveDots(rowAt(index), sentStart + across - windowStart, moved);
            row(out, request.printer, moved);
        }
    }
    if (tape) {
        // The blank lead the tape printer adds by itself, moved to the end.
        for (uint32_t index = 0; index < first; index++) {
            row(out, request.printer, blank);
        }
        cut(out);
    } else {
        formFeed(out);
    }
    return out;
}

void DymoEncoder::moveDots(std::span<const uint8_t> row, int32_t by, std::vector<uint8_t>& into) {
    std::fill(into.begin(), into.end(), 0);
    const auto width = static_cast<int32_t>(into.size() * 8);
    for (size_t byte = 0; byte < row.size(); byte++) {
        if (row[byte] == 0) {
            continue;
        }
        for (int bit = 0; bit < 8; bit++) {
            if ((row[byte] & (0x80 >> bit)) == 0) {
                continue;
            }
            const int32_t dot = static_cast<int32_t>(byte * 8) + bit + by;
            if (dot >= 0 && dot < width) {
                into[static_cast<size_t>(dot / 8)] |= static_cast<uint8_t>(0x80 >> (dot % 8));
            }
        }
    }
}

void DymoEncoder::reset(std::vector<uint8_t>& out) {
    out.insert(out.end(), {kEsc, 0x40});
}

void DymoEncoder::bytesPerLine(std::vector<uint8_t>& out, uint8_t bytes) {
    out.insert(out.end(), {kEsc, 0x44, bytes});
}

void DymoEncoder::dotTab(std::vector<uint8_t>& out, uint8_t bytes) {
    out.insert(out.end(), {kEsc, 0x42, bytes});
}

void DymoEncoder::labelLength(std::vector<uint8_t>& out, uint16_t lines) {
    out.insert(out.end(), {kEsc, 0x4c, static_cast<uint8_t>(lines >> 8), static_cast<uint8_t>(lines & 0xff)});
}

void DymoEncoder::tapeType(std::vector<uint8_t>& out, uint8_t code) {
    out.insert(out.end(), {kEsc, 0x43, code});
}

void DymoEncoder::formFeed(std::vector<uint8_t>& out) {
    out.insert(out.end(), {kEsc, 0x45});
}

void DymoEncoder::cut(std::vector<uint8_t>& out) {
    out.insert(out.end(), {kEsc, 0x45});
}

void DymoEncoder::row(std::vector<uint8_t>& out, Printer printer, std::span<const uint8_t> bytes) const {
    out.push_back(kSyn);
    const RowOrder order = printer == Printer::Label ? labelOrder_ : tapeOrder_;
    if (order == RowOrder::AsSent) {
        out.insert(out.end(), bytes.begin(), bytes.end());
        return;
    }
    for (auto it = bytes.rbegin(); it != bytes.rend(); ++it) {
        out.push_back(reverseBits(*it));
    }
}

}  // namespace printer
