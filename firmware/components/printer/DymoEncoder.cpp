#include "printer/DymoEncoder.h"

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

std::vector<uint8_t> DymoEncoder::encodeCopy(const PrintRequest& request) const {
    std::vector<uint8_t> out;
    out.reserve(16 + static_cast<size_t>(request.rows) * (1 + request.bytesPerRow));
    reset(out);
    if (request.printer == Printer::Tape) {
        tapeType(out, request.tapeType);
        dotTab(out, static_cast<uint8_t>((kTapeHeadBytes - request.bytesPerRow) / 2));
        bytesPerLine(out, request.bytesPerRow);
    } else {
        bytesPerLine(out, request.bytesPerRow);
        labelLength(out, request.pageLength);
    }
    const std::span<const uint8_t> raster(request.raster);
    const auto rowAt = [&](uint32_t index) {
        return raster.subspan(static_cast<size_t>(index) * request.bytesPerRow, request.bytesPerRow);
    };
    uint32_t shift = 0;
    if (request.printer == Printer::Tape) {
        while (shift < tapeLeadShiftRows_ && shift < request.rows && isBlank(rowAt(shift))) {
            shift++;
        }
    }
    for (uint32_t index = shift; index < request.rows; index++) {
        row(out, request.printer, rowAt(index));
    }
    if (request.printer == Printer::Tape) {
        const std::vector<uint8_t> blank(request.bytesPerRow, 0);
        for (uint32_t index = 0; index < shift; index++) {
            row(out, request.printer, blank);
        }
        cut(out);
    } else {
        formFeed(out);
    }
    return out;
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
