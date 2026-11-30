#include "printer/JobRunner.h"

#include "esp_log.h"

namespace printer {

namespace {

constexpr const char* kTag = "job";
constexpr uint8_t kMaxCopies = 99;

bool wellFormed(const PrintRequest& request) {
    const uint8_t headBytes =
        request.printer == Printer::Tape ? DymoEncoder::kTapeHeadBytes : DymoEncoder::kLabelHeadBytes;
    return request.copies >= 1 && request.copies <= kMaxCopies && request.bytesPerRow >= 1 &&
           request.bytesPerRow <= headBytes && request.rows >= 1 &&
           request.raster.size() == static_cast<size_t>(request.bytesPerRow) * request.rows;
}

}  // namespace

JobRunner::JobRunner(
    PrinterSession& session,
    StatusPoller& poller,
    const Clock& clock,
    JobIdGenerator& ids
)
    : session_(session), poller_(poller), clock_(clock), ids_(ids) {
    session_.setSessionListener(this);
}

void JobRunner::addObserver(JobObserver* observer) {
    observers_.push_back(observer);
}

std::expected<std::string, StartRefusal> JobRunner::start(PrintRequest request) {
    // HTTP validation comes first in a later slice; the encoder must never see rows that overrun the raster.
    if (!wellFormed(request)) {
        return std::unexpected(StartRefusal::BadRequest);
    }
    if (busy()) {
        return std::unexpected(StartRefusal::Busy);
    }
    if (!session_.connected()) {
        return std::unexpected(StartRefusal::PrinterDisconnected);
    }
    const Printer printer = request.printer;
    job_ = JobStatus{ids_.next(), printer, request.media, JobState::Sending, request.copies, 0, JobError::None};
    // Replaces the previous job's rows: they were kept for last.bin until now.
    request_ = std::move(request);
    offset_ = calibration_ != nullptr ? calibration_->offsetFor(request_->media) : CalibrationOffset{};
    copy_ = encoder_.encodeCopy(*request_, offset_);
    stopRequested_ = false;
    lastCopyOk_ = false;
    startedAt_ = clock_.nowMs();
    poller_.pin(printer);
    // A label job never waits: an empty label printer still reads as ready until a job fails to feed.
    phase_ = printer == Printer::Tape ? Phase::AwaitingStatus : Phase::ReadyToSend;
    ESP_LOGI(kTag, "job %s: %u copies of %s", job_->id.c_str(), job_->copies, job_->media.c_str());
    return job_->id;
}

void JobRunner::setCalibration(const CalibrationLookup* calibration) {
    calibration_ = calibration;
}

bool JobRunner::cancel() {
    switch (phase_) {
        case Phase::AwaitingStatus:
        case Phase::WaitingForMedia:
            end(JobState::Cancelled, JobError::None);
            return true;
        case Phase::ReadyToSend:
            stopRequested_ = true;
            return true;
        case Phase::CopyInFlight:
        case Phase::CopyFinished:
            // The copy in flight counts as sent; cancel only means something if another would follow it.
            if (job_->copiesSent + 1 < job_->copies) {
                stopRequested_ = true;
                return true;
            }
            return false;
        case Phase::Idle:
        case Phase::Settling:
            return false;
    }
    return false;
}

void JobRunner::tick() {
    if (phase_ == Phase::AwaitingStatus || phase_ == Phase::WaitingForMedia) {
        const auto reading = poller_.reading(Printer::Tape);
        if (!reading || reading->atMs <= startedAt_) {
            return;
        }
        if (reading->state != PrinterState::Ready) {
            if (phase_ != Phase::WaitingForMedia) {
                ESP_LOGI(kTag, "job %s: waiting for a cassette", job_->id.c_str());
            }
            phase_ = Phase::WaitingForMedia;
            job_->state = JobState::WaitingForMedia;
            return;
        }
        phase_ = Phase::ReadyToSend;
        job_->state = JobState::Sending;
    }
    if (phase_ == Phase::CopyFinished) {
        afterCopy();
    }
    if (phase_ == Phase::ReadyToSend) {
        if (stopRequested_) {
            end(JobState::Cancelled, JobError::None);
            return;
        }
        if (session_.send(job_->printer, copy_)) {
            phase_ = Phase::CopyInFlight;
        }
        return;
    }
    if (phase_ == Phase::Settling) {
        if (paperOutSinceStart()) {
            job_->copiesSent--;
            end(JobState::Failed, JobError::PaperOut);
        } else if (clock_.nowMs() - settleFrom_ >= kLabelSettleMs) {
            end(JobState::Done, JobError::None);
        }
    }
}

bool JobRunner::busy() const {
    return phase_ != Phase::Idle;
}

const std::optional<JobStatus>& JobRunner::job() const {
    return job_;
}

const std::optional<PrintRequest>& JobRunner::lastRequest() const {
    return request_;
}

std::optional<std::vector<uint8_t>> JobRunner::lastCopy() const {
    if (!request_ || job_->copiesSent == 0) {
        return std::nullopt;
    }
    return encoder_.encodeCopy(*request_, offset_);
}

void JobRunner::onSendDone(Printer printer, bool ok) {
    if (phase_ != Phase::CopyInFlight || printer != job_->printer) {
        return;
    }
    lastCopyOk_ = ok;
    phase_ = Phase::CopyFinished;
}

void JobRunner::onConnectionChanged(bool connected) {
    if (!connected && busy()) {
        end(JobState::Failed, JobError::PrinterDisconnected);
    }
}

void JobRunner::afterCopy() {
    if (!lastCopyOk_) {
        end(JobState::Failed, JobError::PrinterDisconnected);
        return;
    }
    job_->copiesSent++;
    if (job_->printer == Printer::Label && paperOutSinceStart()) {
        // The copy that failed to feed counts as not sent, so Retry re-sends it.
        job_->copiesSent--;
        end(JobState::Failed, JobError::PaperOut);
        return;
    }
    if (job_->copiesSent >= job_->copies) {
        if (job_->printer == Printer::Label) {
            phase_ = Phase::Settling;
            settleFrom_ = clock_.nowMs();
        } else {
            end(JobState::Done, JobError::None);
        }
        return;
    }
    phase_ = Phase::ReadyToSend;
}

bool JobRunner::paperOutSinceStart() const {
    const auto reading = poller_.reading(Printer::Label);
    return reading && reading->atMs > startedAt_ && reading->state == PrinterState::PaperOut;
}

void JobRunner::end(JobState state, JobError error) {
    job_->state = state;
    job_->error = error;
    phase_ = Phase::Idle;
    poller_.unpin();
    copy_.clear();
    copy_.shrink_to_fit();
    ESP_LOGI(kTag, "job %s ended: state %d, %u of %u sent", job_->id.c_str(), static_cast<int>(state),
             job_->copiesSent, job_->copies);
    for (JobObserver* observer : observers_) {
        observer->onJobEnded(*job_, *request_);
    }
}

}  // namespace printer
