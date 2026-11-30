#pragma once

#include <mutex>
#include <optional>
#include <string>

#include "ota/LastUpdateReport.h"
#include "ota/UpdateRecordStore.h"

namespace ota {

/// How the last update ended, read once at boot from the stored UpdateRecord: the running slot is the one the
/// update wrote (`ok`), or the bootloader dropped that slot (`rolled-back`). Reported until the UI acknowledges it.
/// A record whose slot neither runs nor was dropped predates a USB flash and is discarded.
///
/// The slot decides, not the Version, so a same-Version upload that rolled back still reads `rolled-back`.
class LastUpdate {
public:
    /// `pendingVerify`: this app is new and its self-test has not passed yet, so a rollback may still come.
    /// `invalidPartition`: the slot the bootloader last dropped (esp_ota_get_last_invalid_partition()).
    LastUpdate(
        UpdateRecordStore& records,
        const std::string& runningPartition,
        bool pendingVerify,
        const std::optional<std::string>& invalidPartition
    );

    std::optional<LastUpdateReport> report() const;
    /// The running app awaits its self-test; esp_ota refuses to start another update until it passed.
    bool pendingVerify() const;
    /// The self-test passed: the outcome stands.
    void confirm();
    /// `POST /api/ota/ack`: the UI showed the outcome.
    void ack();

private:
    UpdateRecordStore& records_;
    mutable std::mutex mutex_;
    /// The stored record this boot read, until acknowledged.
    std::optional<UpdateRecord> record_;
    std::optional<LastUpdateReport> report_;
    bool pending_;
};

}  // namespace ota
