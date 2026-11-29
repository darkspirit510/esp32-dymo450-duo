#include "diagnostics/JobHistory.h"

namespace diagnostics {

JobHistory::JobHistory(
    const printer::Clock& clock
)
    : clock_(clock) {}

const std::deque<JobRecord>& JobHistory::jobs() const {
    return jobs_;
}

void JobHistory::onJobEnded(const printer::JobStatus& status, const printer::PrintRequest&) {
    jobs_.push_back({status, clock_.nowMs()});
    while (jobs_.size() > kLength) {
        jobs_.pop_front();
    }
}

}  // namespace diagnostics
