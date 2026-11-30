#pragma once

#include <cstddef>
#include <cstdint>
#include <deque>
#include <map>
#include <optional>
#include <string>
#include <vector>

#include "printer/EndpointMap.h"
#include "printer/UsbTransport.h"

/// A LabelWriter 450 Duo behind UsbTransport, following the driver spike's measurements (#7):
/// - `ESC A` answers one byte: label `03` (also with no paper, until a job fails to feed, then `a1`),
///   tape `c0` with a cassette and `80` without.
/// - A label job sent with no paper is accepted at once and dropped.
/// - A tape job sent with no cassette is held: its bulk OUT stalls, and so does anything behind it.
///
/// Completions are queued and only delivered by `deliver()`, as `usb_host_client_handle_events` would.
class FakePrinter : public printer::UsbTransport {
public:
    explicit FakePrinter(
        std::vector<uint8_t> configDescriptor
    );

    /// The 450 Duo's configuration descriptor as the spike measured it.
    static std::vector<uint8_t> duo450Descriptor();

    void plugIn();
    void unplug();
    void removePaper();
    void loadPaper();
    void removeCassette();
    void insertCassette();
    void setMaxOutTransfer(size_t bytes);
    /// The printer keeps taking `ESC A` on this IN's printer but holds back the replies, as the real Tape
    /// printer does for about 10 s after its last `ESC A` once both printers were polled (#65).
    void holdReplies(uint8_t endpoint);
    /// Delivers the held replies, all at once.
    void releaseReplies(uint8_t endpoint);
    /// The IN endpoint stalls: its pending transfer completes Failed and it takes no new one.
    void stallIn(uint8_t endpoint);

    /// Delivers every queued completion, including ones that callbacks queue meanwhile.
    void deliver();

    /// Every OUT byte the printer took, in order.
    std::vector<uint8_t> outBytes(uint8_t endpoint) const;
    /// OUT bytes without the `ESC A` status requests.
    std::vector<uint8_t> jobBytes(uint8_t endpoint) const;
    size_t statusRequests(uint8_t endpoint) const;
    /// Bytes submitted but held by the printer (tape job with no cassette).
    size_t heldBytes(uint8_t endpoint) const;
    bool inPending(uint8_t endpoint) const;
    /// Times an IN was submitted while one was already pending on that endpoint.
    int doubleInSubmits() const;
    /// Every submission in order: "halt 82", "in 82", "out 02".
    const std::vector<std::string>& submissions() const;

    // UsbTransport
    void setListener(printer::UsbTransportListener* listener) override;
    std::span<const uint8_t> configDescriptor() const override;
    bool submitClearHalt(uint8_t endpoint) override;
    bool submitIn(uint8_t endpoint, size_t length) override;
    bool submitOut(uint8_t endpoint, std::span<const uint8_t> data) override;
    size_t maxOutTransfer() const override;

private:
    bool deliverOne();
    bool deliverOut();
    bool deliverIn();
    uint8_t statusByte(printer::Printer printer) const;
    static bool isStatusRequest(const std::vector<uint8_t>& transfer);

    std::vector<uint8_t> descriptor_;
    printer::EndpointMap endpoints_;
    printer::UsbTransportListener* listener_ = nullptr;
    bool present_ = false;
    bool attached_ = false;
    bool attachPending_ = false;
    bool detachPending_ = false;
    bool paperLoaded_ = true;
    bool feedFailed_ = false;
    bool cassetteIn_ = true;
    size_t maxOutTransfer_ = 4096;
    int doubleInSubmits_ = 0;
    std::optional<uint8_t> controlPending_;
    std::map<uint8_t, bool> inPending_;
    std::map<uint8_t, bool> inStalled_;
    std::map<uint8_t, bool> repliesHeld_;
    std::map<uint8_t, std::deque<std::vector<uint8_t>>> outQueue_;
    std::map<uint8_t, std::deque<uint8_t>> replies_;
    std::map<uint8_t, std::vector<std::vector<uint8_t>>> taken_;
    std::vector<std::string> submissions_;
};
