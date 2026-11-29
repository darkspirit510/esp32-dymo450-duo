#pragma once

#include <cstdint>

#include "printer/JobStatus.h"

namespace diagnostics {

/// One Job history entry: the job as it ended, and the uptime when it did.
struct JobRecord {
    printer::JobStatus status;
    int64_t uptimeMs = 0;
};

}  // namespace diagnostics
