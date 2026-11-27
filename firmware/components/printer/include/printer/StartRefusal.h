#pragma once

namespace printer {

/// Why the job runner did not take a job.
enum class StartRefusal {
    /// A job is waiting or running.
    Busy,
    PrinterDisconnected,
    /// Rows that don't match the raster or the head, or copies outside 1–99.
    BadRequest,
};

}  // namespace printer
