#pragma once

#include <cstddef>
#include <deque>

#include "diagnostics/JobRecord.h"
#include "printer/Clock.h"
#include "printer/JobObserver.h"

namespace diagnostics {

/// The last 20 Print jobs of this boot, oldest first, each as it ended. Lost on reboot: no flash writes.
/// Written from the printer task and read by the HTTP server, both under the printer core's mutex.
class JobHistory : public printer::JobObserver {
public:
    static constexpr size_t kLength = 20;

    explicit JobHistory(
        const printer::Clock& clock
    );

    const std::deque<JobRecord>& jobs() const;

    // JobObserver
    void onJobEnded(const printer::JobStatus& status, const printer::PrintRequest& request) override;

private:
    const printer::Clock& clock_;
    std::deque<JobRecord> jobs_;
};

}  // namespace diagnostics
