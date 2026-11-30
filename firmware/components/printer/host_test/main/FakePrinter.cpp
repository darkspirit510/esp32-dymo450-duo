#include "FakePrinter.h"

#include <cstdio>
#include <cstdlib>

using printer::EndpointMap;
using printer::Printer;
using printer::TransferStatus;

namespace {

constexpr uint8_t kEsc = 0x1b;
constexpr uint8_t kStatusCommand = 0x41;
constexpr uint8_t kLabelReady = 0x03;
constexpr uint8_t kLabelPaperOut = 0xa1;
constexpr uint8_t kTapeReady = 0xc0;
constexpr uint8_t kTapeNoCassette = 0x80;
constexpr int kMaxDeliveries = 100000;

EndpointMap parseOrDie(const std::vector<uint8_t>& descriptor) {
    auto map = EndpointMap::parse(descriptor);
    if (!map) {
        std::printf("FakePrinter: descriptor has no label and tape endpoints\n");
        std::abort();
    }
    return *map;
}

std::string hex(uint8_t value) {
    char text[3];
    std::snprintf(text, sizeof(text), "%02x", value);
    return text;
}

}  // namespace

FakePrinter::FakePrinter(
    std::vector<uint8_t> configDescriptor
)
    : descriptor_(std::move(configDescriptor)), endpoints_(parseOrDie(descriptor_)) {}

std::vector<uint8_t> FakePrinter::duo450Descriptor() {
    return {
        0x09, 0x02, 0x37, 0x00, 0x02, 0x01, 0x00, 0xc0, 0x01,
        0x09, 0x04, 0x00, 0x00, 0x02, 0x07, 0x01, 0x02, 0x00,
        0x07, 0x05, 0x82, 0x02, 0x40, 0x00, 0x00,
        0x07, 0x05, 0x02, 0x02, 0x40, 0x00, 0x00,
        0x09, 0x04, 0x01, 0x00, 0x02, 0x07, 0x01, 0x02, 0x00,
        0x07, 0x05, 0x85, 0x02, 0x40, 0x00, 0x00,
        0x07, 0x05, 0x05, 0x02, 0x40, 0x00, 0x00,
    };
}

void FakePrinter::plugIn() {
    present_ = true;
    attachPending_ = true;
}

void FakePrinter::unplug() {
    present_ = false;
    detachPending_ = true;
}

void FakePrinter::removePaper() {
    paperLoaded_ = false;
}

void FakePrinter::loadPaper() {
    paperLoaded_ = true;
    feedFailed_ = false;
}

void FakePrinter::removeCassette() {
    cassetteIn_ = false;
}

void FakePrinter::insertCassette() {
    cassetteIn_ = true;
}

void FakePrinter::setMaxOutTransfer(size_t bytes) {
    maxOutTransfer_ = bytes;
}

void FakePrinter::holdReplies(uint8_t endpoint) {
    repliesHeld_[endpoint] = true;
}

void FakePrinter::releaseReplies(uint8_t endpoint) {
    repliesHeld_[endpoint] = false;
}

void FakePrinter::stallIn(uint8_t endpoint) {
    inStalled_[endpoint] = true;
}

void FakePrinter::deliver() {
    for (int i = 0; i < kMaxDeliveries; i++) {
        if (!deliverOne()) {
            return;
        }
    }
    std::printf("FakePrinter: deliveries never settle\n");
    std::abort();
}

bool FakePrinter::deliverOne() {
    if (detachPending_) {
        detachPending_ = false;
        attachPending_ = false;
        const bool wasAttached = attached_;
        attached_ = false;
        std::vector<uint8_t> ins;
        for (auto& [endpoint, pending] : inPending_) {
            if (pending) {
                ins.push_back(endpoint);
            }
            pending = false;
        }
        std::vector<uint8_t> outs;
        for (auto& [endpoint, queue] : outQueue_) {
            for (size_t n = 0; n < queue.size(); n++) {
                outs.push_back(endpoint);
            }
            queue.clear();
        }
        replies_.clear();
        controlPending_.reset();
        for (uint8_t endpoint : ins) {
            listener_->onInDone(endpoint, TransferStatus::NoDevice, {});
        }
        for (uint8_t endpoint : outs) {
            listener_->onOutDone(endpoint, TransferStatus::NoDevice);
        }
        if (wasAttached) {
            listener_->onDetached();
        }
        return true;
    }
    if (attachPending_ && present_) {
        attachPending_ = false;
        attached_ = true;
        listener_->onAttached();
        return true;
    }
    if (controlPending_) {
        const uint8_t endpoint = *controlPending_;
        controlPending_.reset();
        listener_->onClearHaltDone(endpoint, TransferStatus::Completed);
        return true;
    }
    return deliverOut() || deliverIn();
}

bool FakePrinter::deliverOut() {
    for (auto& [endpoint, queue] : outQueue_) {
        if (queue.empty()) {
            continue;
        }
        const Printer printer = *endpoints_.printerOf(endpoint);
        const bool status = isStatusRequest(queue.front());
        if (printer == Printer::Tape && !status && !cassetteIn_) {
            continue;
        }
        const uint8_t out = endpoint;
        taken_[out].push_back(queue.front());
        queue.pop_front();
        if (status) {
            replies_[endpoints_.in(printer)].push_back(statusByte(printer));
        } else if (printer == Printer::Label && !paperLoaded_) {
            feedFailed_ = true;
        }
        listener_->onOutDone(out, TransferStatus::Completed);
        return true;
    }
    return false;
}

bool FakePrinter::deliverIn() {
    for (auto& [endpoint, stalled] : inStalled_) {
        if (stalled && inPending_[endpoint]) {
            const uint8_t in = endpoint;
            inPending_[in] = false;
            listener_->onInDone(in, TransferStatus::Failed, {});
            return true;
        }
    }
    for (auto& [endpoint, queue] : replies_) {
        if (queue.empty() || !inPending_[endpoint] || repliesHeld_[endpoint]) {
            continue;
        }
        const uint8_t in = endpoint;
        const uint8_t reply = queue.front();
        queue.pop_front();
        inPending_[in] = false;
        const uint8_t data[] = {reply};
        listener_->onInDone(in, TransferStatus::Completed, data);
        return true;
    }
    return false;
}

uint8_t FakePrinter::statusByte(Printer printer) const {
    if (printer == Printer::Label) {
        return feedFailed_ ? kLabelPaperOut : kLabelReady;
    }
    return cassetteIn_ ? kTapeReady : kTapeNoCassette;
}

bool FakePrinter::isStatusRequest(const std::vector<uint8_t>& transfer) {
    return transfer.size() == 2 && transfer[0] == kEsc && transfer[1] == kStatusCommand;
}

std::vector<uint8_t> FakePrinter::outBytes(uint8_t endpoint) const {
    std::vector<uint8_t> bytes;
    const auto found = taken_.find(endpoint);
    if (found == taken_.end()) {
        return bytes;
    }
    for (const auto& transfer : found->second) {
        bytes.insert(bytes.end(), transfer.begin(), transfer.end());
    }
    return bytes;
}

std::vector<uint8_t> FakePrinter::jobBytes(uint8_t endpoint) const {
    std::vector<uint8_t> bytes;
    const auto found = taken_.find(endpoint);
    if (found == taken_.end()) {
        return bytes;
    }
    for (const auto& transfer : found->second) {
        if (!isStatusRequest(transfer)) {
            bytes.insert(bytes.end(), transfer.begin(), transfer.end());
        }
    }
    return bytes;
}

size_t FakePrinter::statusRequests(uint8_t endpoint) const {
    size_t count = 0;
    const auto found = taken_.find(endpoint);
    if (found == taken_.end()) {
        return count;
    }
    for (const auto& transfer : found->second) {
        if (isStatusRequest(transfer)) {
            count++;
        }
    }
    return count;
}

size_t FakePrinter::heldBytes(uint8_t endpoint) const {
    size_t bytes = 0;
    const auto found = outQueue_.find(endpoint);
    if (found == outQueue_.end()) {
        return bytes;
    }
    for (const auto& transfer : found->second) {
        bytes += transfer.size();
    }
    return bytes;
}

bool FakePrinter::inPending(uint8_t endpoint) const {
    const auto found = inPending_.find(endpoint);
    return found != inPending_.end() && found->second;
}

int FakePrinter::doubleInSubmits() const {
    return doubleInSubmits_;
}

const std::vector<std::string>& FakePrinter::submissions() const {
    return submissions_;
}

void FakePrinter::setListener(printer::UsbTransportListener* listener) {
    listener_ = listener;
}

std::span<const uint8_t> FakePrinter::configDescriptor() const {
    if (!attached_) {
        return {};
    }
    return descriptor_;
}

bool FakePrinter::submitClearHalt(uint8_t endpoint) {
    if (!attached_ || !present_ || controlPending_) {
        return false;
    }
    submissions_.push_back("halt " + hex(endpoint));
    controlPending_ = endpoint;
    return true;
}

bool FakePrinter::submitIn(uint8_t endpoint, size_t length) {
    (void)length;
    if (!attached_ || !present_) {
        return false;
    }
    submissions_.push_back("in " + hex(endpoint));
    if (inStalled_[endpoint]) {
        return false;
    }
    if (inPending_[endpoint]) {
        doubleInSubmits_++;
        return false;
    }
    inPending_[endpoint] = true;
    return true;
}

bool FakePrinter::submitOut(uint8_t endpoint, std::span<const uint8_t> data) {
    if (!attached_ || !present_ || data.size() > maxOutTransfer_) {
        return false;
    }
    submissions_.push_back("out " + hex(endpoint));
    outQueue_[endpoint].emplace_back(data.begin(), data.end());
    return true;
}

size_t FakePrinter::maxOutTransfer() const {
    return maxOutTransfer_;
}
