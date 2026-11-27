#pragma once

namespace printer {

/// `job.error` of a failed job.
enum class JobError {
    None,
    PaperOut,
    PrinterDisconnected,
};

}  // namespace printer
