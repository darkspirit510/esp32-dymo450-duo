#pragma once

#include <cstdint>
#include <string>

#include "printer/JobError.h"
#include "printer/JobState.h"
#include "printer/Printer.h"

namespace printer {

/// The running job, or the most recent one: `job` in `GET /api/status`.
struct JobStatus {
    /// `<bootId>-<n>`.
    std::string id;
    Printer printer = Printer::Tape;
    std::string media;
    JobState state = JobState::Sending;
    uint8_t copies = 0;
    uint8_t copiesSent = 0;
    JobError error = JobError::None;
};

}  // namespace printer
