#pragma once

#include <mutex>
#include <optional>
#include <string>

#include "ota/LastUpdateReport.h"
#include "ota/UpdateRecordStore.h"

namespace ota {

/// How the last update ended, read once at boot from the stored UpdateRecord: the running slot is the one the
/// update wrote (`ok`) or not (`rolled-back`). Reported until the UI acknowledges it.
///
/// The slot decides, not the Version, so a same-Version upload that rolled back still reads `rolled-back`.
class LastUpdate {
public:
    /// `pendingVerify`: this app is new and its self-test has not passed yet, so a rollback may still come.
    LastUpdate(
        UpdateRecordStore& records,
        const std::string& runningPartition,
        bool pendingVerify
    );

    std::optional<LastUpdateReport> report() const;
    /// The self-test passed: the outcome stands.
    void confirm();
    /// `POST /api/ota/ack`: the UI showed the outcome.
    void ack();

private:
    UpdateRecordStore& records_;
    mutable std::mutex mutex_;
    std::optional<LastUpdateReport> report_;
    bool pending_;
};

}  // namespace ota
