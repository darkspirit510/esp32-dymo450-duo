#pragma once

#include <array>
#include <cstdint>
#include <optional>

#include "printer/Clock.h"
#include "printer/Printer.h"
#include "printer/PrinterSession.h"
#include "printer/StatusListener.h"
#include "printer/StatusReading.h"

namespace printer {

/// Reads `ESC A` from one printer only (driver rule 2), about every second.
///
/// - The printer asked for by the status poll is the one checked; the other is `not-checked`.
/// - After a switch it stays at least about 5 s before switching again, so two devices asking for
///   different printers alternate instead of interleaving.
/// - While a job waits or runs it is pinned to the job's printer, whatever is asked for.
/// - At most one `ESC A` is unanswered at a time; the next goes out after the reply or after kUnansweredRetryMs.
class StatusPoller : public StatusListener {
public:
    static constexpr int64_t kPollIntervalMs = 1000;
    static constexpr int64_t kSwitchHoldMs = 5000;
    /// A request older than this (about two missed polls) no longer wants its printer.
    static constexpr int64_t kRequestFreshMs = 2000;
    /// An unanswered `ESC A` is asked again after this. The Tape printer may hold its reply until about 10 s
    /// after the last `ESC A` it got, so asking sooner would keep it from ever answering (#65).
    static constexpr int64_t kUnansweredRetryMs = 15000;

    StatusPoller(
        PrinterSession& session,
        const Clock& clock
    );

    /// A status poll asked for `printer` (`GET /api/status?printer=…`). A tick switches to the other
    /// printer when it was asked for within kRequestFreshMs and the hold has passed.
    void request(Printer printer);
    void pin(Printer printer);
    void unpin();
    void tick();

    Printer checked() const;
    /// `NotChecked` for the other printer, while disconnected, and until the first reply.
    PrinterState state(Printer printer) const;
    /// The latest reading of `printer` since the poller switched to it.
    std::optional<StatusReading> reading(Printer printer) const;

    // StatusListener
    void onStatusByte(Printer printer, uint8_t status) override;

private:
    static PrinterState decode(Printer printer, uint8_t status);
    static size_t index(Printer printer);
    static Printer other(Printer printer);
    void switchTo(Printer printer);

    PrinterSession& session_;
    const Clock& clock_;
    Printer checked_ = Printer::Tape;
    std::array<std::optional<int64_t>, 2> requestedAt_{};
    std::optional<int64_t> switchedAt_;
    std::optional<int64_t> polledAt_;
    /// When the `ESC A` still waiting for its reply was sent.
    std::optional<int64_t> unansweredSince_;
    bool pinned_ = false;
    std::array<std::optional<StatusReading>, 2> readings_{};
};

}  // namespace printer
