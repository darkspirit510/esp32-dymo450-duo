#pragma once

namespace printer {

/// `job.state` in `GET /api/status`.
enum class JobState {
    Sending,
    WaitingForMedia,
    Done,
    Failed,
    Cancelled,
};

}  // namespace printer
