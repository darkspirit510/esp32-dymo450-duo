#pragma once

namespace printer {

/// Why the job runner did not take a job.
enum class StartRefusal {
    /// A job is waiting or running.
    Busy,
    PrinterDisconnected,
};

}  // namespace printer
