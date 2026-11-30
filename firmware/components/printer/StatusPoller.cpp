#include "printer/StatusPoller.h"

#include "esp_log.h"

namespace printer {

namespace {

constexpr const char* kTag = "printer";

// ESC A bits, from the DYMO Tech Ref and confirmed by the driver spike (#7).
constexpr uint8_t kLabelNoPaper = 0x20;
constexpr uint8_t kTapeCassettePresent = 0x40;
/// A reply this late is logged: the printer held it back.
constexpr int64_t kLateReplyMs = 2000;

const char* nameOf(Printer printer) {
    return printer == Printer::Label ? "label" : "tape";
}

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
        unansweredSince_.reset();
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
    if (unansweredSince_ && now - *unansweredSince_ < kUnansweredRetryMs) {
        return;
    }
    if (unansweredSince_) {
        ESP_LOGD(kTag, "no status reply from the %s printer for %lld ms, asking again", nameOf(checked_),
                 static_cast<long long>(now - *unansweredSince_));
    }
    if (session_.requestStatus(checked_)) {
        polledAt_ = now;
        unansweredSince_ = now;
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
    const int64_t now = clock_.nowMs();
    if (unansweredSince_ && now - *unansweredSince_ >= kLateReplyMs) {
        ESP_LOGI(kTag, "the %s printer answered ESC A after %lld ms", nameOf(printer),
                 static_cast<long long>(now - *unansweredSince_));
    }
    readings_[index(printer)] = StatusReading{decode(printer, status), now};
    unansweredSince_.reset();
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
    ESP_LOGD(kTag, "status poller switches to %s", nameOf(printer));
    checked_ = printer;
    switchedAt_ = clock_.nowMs();
    polledAt_.reset();
    unansweredSince_.reset();
    readings_ = {};
}

}  // namespace printer
