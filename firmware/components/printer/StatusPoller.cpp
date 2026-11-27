#include "printer/StatusPoller.h"

namespace printer {

namespace {

// ESC A bits, from the DYMO Tech Ref and confirmed by the driver spike (#7).
constexpr uint8_t kLabelNoPaper = 0x20;
constexpr uint8_t kTapeCassettePresent = 0x40;

}  // namespace

StatusPoller::StatusPoller(
    PrinterSession& session,
    const Clock& clock
)
    : session_(session), clock_(clock) {
    session_.setStatusListener(this);
}

void StatusPoller::request(Printer printer) {
    requestedAt_[index(printer)] = clock_.nowMs();
}

void StatusPoller::pin(Printer printer) {
    pinned_ = true;
    if (printer != checked_) {
        switchTo(printer);
    }
}

void StatusPoller::unpin() {
    pinned_ = false;
}

void StatusPoller::tick() {
    if (!session_.connected()) {
        readings_ = {};
        polledAt_.reset();
        return;
    }
    const int64_t now = clock_.nowMs();
    const bool settled = !switchedAt_ || now - *switchedAt_ >= kSwitchHoldMs;
    const auto otherAskedAt = requestedAt_[index(other(checked_))];
    const bool otherWanted = otherAskedAt && now - *otherAskedAt <= kRequestFreshMs;
    if (!pinned_ && otherWanted && settled) {
        switchTo(other(checked_));
    }
    if (polledAt_ && now - *polledAt_ < kPollIntervalMs) {
        return;
    }
    if (session_.requestStatus(checked_)) {
        polledAt_ = now;
    }
}

Printer StatusPoller::checked() const {
    return checked_;
}

PrinterState StatusPoller::state(Printer printer) const {
    const auto latest = reading(printer);
    if (!latest) {
        return PrinterState::NotChecked;
    }
    return latest->state;
}

std::optional<StatusReading> StatusPoller::reading(Printer printer) const {
    if (printer != checked_ || !session_.connected()) {
        return std::nullopt;
    }
    return readings_[index(printer)];
}

void StatusPoller::onStatusByte(Printer printer, uint8_t status) {
    // A late reply from the printer polled before a switch says nothing about the one checked now.
    if (printer != checked_) {
        return;
    }
    readings_[index(printer)] = StatusReading{decode(printer, status), clock_.nowMs()};
}

PrinterState StatusPoller::decode(Printer printer, uint8_t status) {
    if (printer == Printer::Label) {
        return (status & kLabelNoPaper) != 0 ? PrinterState::PaperOut : PrinterState::Ready;
    }
    return (status & kTapeCassettePresent) != 0 ? PrinterState::Ready : PrinterState::NoCassette;
}

size_t StatusPoller::index(Printer printer) {
    return printer == Printer::Label ? 0 : 1;
}

Printer StatusPoller::other(Printer printer) {
    return printer == Printer::Label ? Printer::Tape : Printer::Label;
}

void StatusPoller::switchTo(Printer printer) {
    checked_ = printer;
    switchedAt_ = clock_.nowMs();
    polledAt_.reset();
    readings_ = {};
}

}  // namespace printer
