#pragma once

#include <cstdint>
#include <expected>
#include <optional>
#include <string>
#include <vector>

#include "printer/CalibrationLookup.h"
#include "printer/CalibrationOffset.h"
#include "printer/Clock.h"
#include "printer/DymoEncoder.h"
#include "printer/JobIdGenerator.h"
#include "printer/JobObserver.h"
#include "printer/JobStatus.h"
#include "printer/PrintRequest.h"
#include "printer/PrinterSession.h"
#include "printer/SessionListener.h"
#include "printer/StartRefusal.h"
#include "printer/StatusPoller.h"

namespace printer {

/// Runs one Print job at a time, for both printers combined.
///
/// - Tape: waits as `waiting-for-media`, with nothing sent, until the poller reads a cassette.
/// - Copies go out one after another, each a whole DYMO copy; Cancel stops between copies, and the copy
///   in flight always finishes. No USB transfer is ever aborted.
/// - Label: a job never waits; after the last copy the settle window decides `done` or `failed` / `paper-out`.
/// - Printer gone → `failed` / `printer-disconnected`.
/// - The rows stay until the next job starts (for `last.bin`).
///
/// Driven by tick(); session callbacks only record what happened.
class JobRunner : public SessionListener {
public:
    /// Paper-out showed 740 ms after a label job started on the real 450 Duo; 2 s keeps at least 1 s headroom.
    static constexpr int64_t kLabelSettleMs = 2000;

    JobRunner(
        PrinterSession& session,
        StatusPoller& poller,
        const Clock& clock,
        JobIdGenerator& ids
    );

    /// Each observer hears every job end, in the order added.
    void addObserver(JobObserver* observer);
    /// Where each job reads its Media's Calibration offset when it starts; without one, nothing is moved.
    void setCalibration(const CalibrationLookup* calibration);

    /// Takes the job and returns its ID, or says why not. The job runs in the background.
    std::expected<std::string, StartRefusal> start(PrintRequest request);
    /// Discards a waiting job or flags a sending one to stop after the current copy.
    /// False if there is nothing that would end as `cancelled`.
    bool cancel();
    void tick();

    /// A job is waiting or sending.
    bool busy() const;
    /// The running job, or the most recent one; empty before the first job this boot.
    const std::optional<JobStatus>& job() const;
    /// The most recent job's request, rows included, kept until the next job starts.
    const std::optional<PrintRequest>& lastRequest() const;
    /// One copy of the most recent job, rebuilt by the encoder that printed it with the same offset; empty unless that job sent
    /// at least one copy.
    std::optional<std::vector<uint8_t>> lastCopy() const;

    // SessionListener
    void onSendDone(Printer printer, bool ok) override;
    void onConnectionChanged(bool connected) override;

private:
    enum class Phase {
        Idle,
        AwaitingStatus,
        WaitingForMedia,
        ReadyToSend,
        CopyInFlight,
        CopyFinished,
        Settling,
    };

    void end(JobState state, JobError error);
    bool paperOutSinceStart() const;
    void afterCopy();

    PrinterSession& session_;
    StatusPoller& poller_;
    const Clock& clock_;
    JobIdGenerator& ids_;
    DymoEncoder encoder_;
    std::vector<JobObserver*> observers_;
    const CalibrationLookup* calibration_ = nullptr;
    /// The running or most recent job's Calibration offset, read when it started.
    CalibrationOffset offset_;
    std::optional<JobStatus> job_;
    std::optional<PrintRequest> request_;
    std::vector<uint8_t> copy_;
    Phase phase_ = Phase::Idle;
    bool stopRequested_ = false;
    bool lastCopyOk_ = false;
    int64_t startedAt_ = 0;
    int64_t settleFrom_ = 0;
};

}  // namespace printer
