#pragma once

namespace printer {

/// A printer's state as `GET /api/status` reports it.
enum class PrinterState {
    Ready,
    /// Tape only; visible while idle.
    NoCassette,
    /// Label only; visible only after a job failed to feed, clears when paper is reloaded.
    PaperOut,
    /// Not the printer being polled, or no reply yet.
    NotChecked,
};

}  // namespace printer
