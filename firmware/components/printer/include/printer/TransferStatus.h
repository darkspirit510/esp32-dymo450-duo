#pragma once

namespace printer {

/// How a USB transfer ended.
enum class TransferStatus {
    Completed,
    Failed,
    /// The device went away while the transfer was pending.
    NoDevice,
};

}  // namespace printer
