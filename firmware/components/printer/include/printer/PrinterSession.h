#pragma once

#include <array>
#include <cstddef>
#include <cstdint>
#include <optional>
#include <span>

#include "printer/EndpointMap.h"
#include "printer/Printer.h"
#include "printer/SessionListener.h"
#include "printer/StatusListener.h"
#include "printer/UsbTransport.h"

namespace printer {

/// The attached 450 Duo, following the driver rules from the spike (#7):
/// - endpoints come from the configuration descriptor;
/// - CLEAR_FEATURE(ENDPOINT_HALT) goes to all four bulk endpoints once at attach, before any bulk traffic;
/// - one bulk IN is always pending per printer, resubmitted from its callback and never cancelled;
/// - a printer's OUT pipe carries one thing at a time: a status request or job bytes.
class PrinterSession : public UsbTransportListener {
public:
    explicit PrinterSession(
        UsbTransport& transport
    );

    void setStatusListener(StatusListener* listener);
    void setSessionListener(SessionListener* listener);

    /// Attached, halts cleared and both IN transfers pending.
    bool connected() const;
    /// Nothing in flight on the printer's OUT pipe.
    bool outIdle(Printer printer) const;
    /// Sends `ESC A`. Refused while disconnected or while the OUT pipe is busy.
    bool requestStatus(Printer printer);
    /// Sends `bytes` in transfer-sized pieces, then reports onSendDone. `bytes` must stay valid until then.
    /// Refused while disconnected or while the OUT pipe is busy.
    bool send(Printer printer, std::span<const uint8_t> bytes);

    // UsbTransportListener
    void onAttached() override;
    void onDetached() override;
    void onClearHaltDone(uint8_t endpoint, TransferStatus status) override;
    void onInDone(uint8_t endpoint, TransferStatus status, std::span<const uint8_t> data) override;
    void onOutDone(uint8_t endpoint, TransferStatus status) override;

private:
    enum class OutUse {
        Idle,
        Status,
        Job,
    };

    struct OutPipe {
        OutUse use = OutUse::Idle;
        std::span<const uint8_t> job;
        size_t sent = 0;
        size_t inFlight = 0;
    };

    static size_t index(Printer printer);
    bool submitNextHalt();
    bool submitNextJobPiece(Printer printer);
    void finishJob(Printer printer, bool ok);
    /// The status channel is gone while still attached: report the printer as disconnected rather than
    /// stay connected with no IN pending. Only a re-plug attaches it again.
    void lose();

    UsbTransport& transport_;
    StatusListener* statusListener_ = nullptr;
    SessionListener* sessionListener_ = nullptr;
    std::optional<EndpointMap> endpoints_;
    std::array<uint8_t, 4> haltOrder_{};
    size_t haltsDone_ = 0;
    bool connected_ = false;
    std::array<OutPipe, 2> out_{};
};

}  // namespace printer
