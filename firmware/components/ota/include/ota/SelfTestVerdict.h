#pragma once

namespace ota {

enum class SelfTestVerdict {
    Pending,
    /// Mark the app valid and cancel the rollback.
    Passed,
    /// Mark the app invalid and reboot into the previous one.
    Failed,
};

}  // namespace ota
