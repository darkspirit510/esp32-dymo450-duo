#include "printer/PrinterSession.h"

#include <algorithm>

#include "esp_log.h"

namespace printer {

namespace {

constexpr const char* kTag = "printer";
constexpr uint8_t kStatusRequest[] = {0x1b, 0x41};
constexpr Printer kPrinters[] = {Printer::Label, Printer::Tape};

}  // namespace

PrinterSession::PrinterSession(
    UsbTransport& transport
)
    : transport_(transport) {
    transport_.setListener(this);
}

void PrinterSession::setStatusListener(StatusListener* listener) {
    statusListener_ = listener;
}

void PrinterSession::setSessionListener(SessionListener* listener) {
    sessionListener_ = listener;
}

bool PrinterSession::connected() const {
    return connected_;
}

bool PrinterSession::outIdle(Printer printer) const {
    return out_[index(printer)].use == OutUse::Idle;
}

bool PrinterSession::requestStatus(Printer printer) {
    OutPipe& pipe = out_[index(printer)];
    if (!connected_ || pipe.use != OutUse::Idle) {
        return false;
    }
    if (!transport_.submitOut(endpoints_->out(printer), kStatusRequest)) {
        return false;
    }
    pipe.use = OutUse::Status;
    return true;
}

bool PrinterSession::send(Printer printer, std::span<const uint8_t> bytes) {
    OutPipe& pipe = out_[index(printer)];
    if (!connected_ || pipe.use != OutUse::Idle) {
        return false;
    }
    pipe = OutPipe{OutUse::Job, bytes, 0, 0};
    if (!submitNextJobPiece(printer)) {
        pipe = OutPipe{};
        return false;
    }
    return true;
}

void PrinterSession::onAttached() {
    if (endpoints_) {
        return;
    }
    endpoints_ = EndpointMap::parse(transport_.configDescriptor());
    if (!endpoints_) {
        ESP_LOGE(kTag, "attached device has no label and tape bulk endpoints");
        return;
    }
    haltOrder_ = {
        endpoints_->in(Printer::Label),
        endpoints_->out(Printer::Label),
        endpoints_->in(Printer::Tape),
        endpoints_->out(Printer::Tape),
    };
    haltsDone_ = 0;
    if (!submitNextHalt()) {
        ESP_LOGE(kTag, "could not clear the endpoint halts");
        endpoints_.reset();
    }
}

void PrinterSession::onDetached() {
    lose();
}

void PrinterSession::lose() {
    const bool wasConnected = connected_;
    connected_ = false;
    endpoints_.reset();
    out_ = {};
    if (wasConnected && sessionListener_ != nullptr) {
        sessionListener_->onConnectionChanged(false);
    }
}

void PrinterSession::onClearHaltDone(uint8_t endpoint, TransferStatus status) {
    if (!endpoints_ || connected_ || haltsDone_ >= haltOrder_.size() || haltOrder_[haltsDone_] != endpoint) {
        return;
    }
    if (status != TransferStatus::Completed) {
        ESP_LOGE(kTag, "CLEAR_FEATURE(ENDPOINT_HALT) failed on 0x%02x", endpoint);
        endpoints_.reset();
        return;
    }
    haltsDone_++;
    if (haltsDone_ < haltOrder_.size()) {
        if (!submitNextHalt()) {
            endpoints_.reset();
        }
        return;
    }
    for (Printer printer : kPrinters) {
        if (!transport_.submitIn(endpoints_->in(printer), endpoints_->inPacketSize(printer))) {
            ESP_LOGE(kTag, "could not submit the IN transfer on 0x%02x", endpoints_->in(printer));
            endpoints_.reset();
            return;
        }
    }
    connected_ = true;
    ESP_LOGI(kTag, "450 Duo attached");
    if (sessionListener_ != nullptr) {
        sessionListener_->onConnectionChanged(true);
    }
}

void PrinterSession::onInDone(uint8_t endpoint, TransferStatus status, std::span<const uint8_t> data) {
    if (!connected_ || status == TransferStatus::NoDevice) {
        return;
    }
    const auto printer = endpoints_->printerOf(endpoint);
    if (!printer) {
        return;
    }
    if (status != TransferStatus::Completed) {
        ESP_LOGE(kTag, "the IN transfer on 0x%02x failed", endpoint);
        lose();
        return;
    }
    if (!data.empty() && statusListener_ != nullptr) {
        statusListener_->onStatusByte(*printer, data.back());
    }
    // Driver rule 1: keep one IN pending at all times, resubmitted from here and never cancelled.
    if (!transport_.submitIn(endpoint, endpoints_->inPacketSize(*printer))) {
        ESP_LOGE(kTag, "could not resubmit the IN transfer on 0x%02x", endpoint);
        lose();
    }
}

void PrinterSession::onOutDone(uint8_t endpoint, TransferStatus status) {
    if (!connected_) {
        return;
    }
    const auto printer = endpoints_->printerOf(endpoint);
    if (!printer) {
        return;
    }
    OutPipe& pipe = out_[index(*printer)];
    if (pipe.use == OutUse::Status) {
        pipe = OutPipe{};
        return;
    }
    if (pipe.use != OutUse::Job) {
        return;
    }
    if (status != TransferStatus::Completed) {
        finishJob(*printer, false);
        return;
    }
    pipe.sent += pipe.inFlight;
    pipe.inFlight = 0;
    if (pipe.sent >= pipe.job.size()) {
        finishJob(*printer, true);
        return;
    }
    if (!submitNextJobPiece(*printer)) {
        finishJob(*printer, false);
    }
}

size_t PrinterSession::index(Printer printer) {
    return printer == Printer::Label ? 0 : 1;
}

bool PrinterSession::submitNextHalt() {
    return transport_.submitClearHalt(haltOrder_[haltsDone_]);
}

bool PrinterSession::submitNextJobPiece(Printer printer) {
    OutPipe& pipe = out_[index(printer)];
    const size_t piece = std::min(transport_.maxOutTransfer(), pipe.job.size() - pipe.sent);
    if (!transport_.submitOut(endpoints_->out(printer), pipe.job.subspan(pipe.sent, piece))) {
        return false;
    }
    pipe.inFlight = piece;
    return true;
}

void PrinterSession::finishJob(Printer printer, bool ok) {
    out_[index(printer)] = OutPipe{};
    if (sessionListener_ != nullptr) {
        sessionListener_->onSendDone(printer, ok);
    }
}

}  // namespace printer
