#pragma once

#include <cstdint>
#include <optional>
#include <span>

#include "printer/Printer.h"

namespace printer {

/// The bulk endpoints of both printers, read from the configuration descriptor. Never hard-coded:
/// an older Duo model used different addresses.
class EndpointMap {
public:
    /// Interface 0 is the Label printer, interface 1 the Tape printer. Empty unless both have a bulk IN and OUT.
    static std::optional<EndpointMap> parse(std::span<const uint8_t> configDescriptor);

    uint8_t in(Printer printer) const;
    uint8_t out(Printer printer) const;
    /// Max packet size of the printer's bulk IN endpoint; an IN transfer asks for this many bytes.
    uint16_t inPacketSize(Printer printer) const;
    /// The printer that owns `endpoint`, if any.
    std::optional<Printer> printerOf(uint8_t endpoint) const;

private:
    struct Pipes {
        uint8_t in = 0;
        uint8_t out = 0;
        uint16_t inPacketSize = 0;
    };

    EndpointMap(
        Pipes label,
        Pipes tape
    );

    const Pipes& pipes(Printer printer) const;

    Pipes label_;
    Pipes tape_;
};

}  // namespace printer
