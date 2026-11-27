#pragma once

namespace printer {

/// One half of the LabelWriter 450 Duo: interface 0 prints on paper labels, interface 1 on D1 tape.
enum class Printer {
    Label,
    Tape,
};

}  // namespace printer
