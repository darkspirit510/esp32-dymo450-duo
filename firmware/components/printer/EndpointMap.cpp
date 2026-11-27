#include "printer/EndpointMap.h"

namespace printer {

namespace {

constexpr uint8_t kInterfaceDescriptor = 0x04;
constexpr uint8_t kEndpointDescriptor = 0x05;
constexpr uint8_t kTransferTypeMask = 0x03;
constexpr uint8_t kBulk = 0x02;
constexpr uint8_t kDirectionIn = 0x80;
constexpr uint8_t kLabelInterface = 0;
constexpr uint8_t kTapeInterface = 1;
// Bits 11-12 of wMaxPacketSize count extra high-bandwidth transactions, not bytes.
constexpr uint16_t kPacketSizeMask = 0x07ff;

}  // namespace

std::optional<EndpointMap> EndpointMap::parse(std::span<const uint8_t> configDescriptor) {
    Pipes label;
    Pipes tape;
    Pipes* current = nullptr;
    size_t offset = 0;
    while (offset < configDescriptor.size()) {
        const size_t length = configDescriptor[offset];
        if (length < 2 || offset + length > configDescriptor.size()) {
            return std::nullopt;
        }
        const auto entry = configDescriptor.subspan(offset, length);
        const uint8_t type = entry[1];
        if (type == kInterfaceDescriptor && length >= 9) {
            const uint8_t number = entry[2];
            const uint8_t alternate = entry[3];
            current = nullptr;
            if (alternate == 0 && number == kLabelInterface) {
                current = &label;
            } else if (alternate == 0 && number == kTapeInterface) {
                current = &tape;
            }
        } else if (type == kEndpointDescriptor && length >= 7 && current != nullptr) {
            const uint8_t address = entry[2];
            const uint8_t attributes = entry[3];
            const uint16_t packetSize = static_cast<uint16_t>((entry[4] | (entry[5] << 8)) & kPacketSizeMask);
            if ((attributes & kTransferTypeMask) == kBulk) {
                if ((address & kDirectionIn) != 0) {
                    current->in = address;
                    current->inPacketSize = packetSize;
                } else {
                    current->out = address;
                }
            }
        }
        offset += length;
    }
    if (label.in == 0 || label.out == 0 || tape.in == 0 || tape.out == 0) {
        return std::nullopt;
    }
    return EndpointMap(label, tape);
}

EndpointMap::EndpointMap(
    Pipes label,
    Pipes tape
)
    : label_(label), tape_(tape) {}

const EndpointMap::Pipes& EndpointMap::pipes(Printer printer) const {
    if (printer == Printer::Label) {
        return label_;
    }
    return tape_;
}

uint8_t EndpointMap::in(Printer printer) const {
    return pipes(printer).in;
}

uint8_t EndpointMap::out(Printer printer) const {
    return pipes(printer).out;
}

uint16_t EndpointMap::inPacketSize(Printer printer) const {
    return pipes(printer).inPacketSize;
}

std::optional<Printer> EndpointMap::printerOf(uint8_t endpoint) const {
    if (endpoint == label_.in || endpoint == label_.out) {
        return Printer::Label;
    }
    if (endpoint == tape_.in || endpoint == tape_.out) {
        return Printer::Tape;
    }
    return std::nullopt;
}

}  // namespace printer
