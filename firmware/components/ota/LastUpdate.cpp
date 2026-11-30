#include "ota/LastUpdate.h"

namespace ota {

LastUpdate::LastUpdate(
    UpdateRecordStore& records,
    const std::string& runningPartition,
    bool pendingVerify,
    const std::optional<std::string>& invalidPartition
)
    : records_(records), pending_(pendingVerify) {
    record_ = records_.load();
    if (!record_) {
        return;
    }
    if (record_->partition == runningPartition) {
        report_ = LastUpdateReport{UpdateResult::Ok, record_->version};
    } else if (invalidPartition == record_->partition) {
        report_ = LastUpdateReport{UpdateResult::RolledBack, record_->version};
    } else {
        // The bootloader never dropped the target slot: a USB flash replaced everything since the record was made.
        records_.clear();
        record_.reset();
    }
}

std::optional<LastUpdateReport> LastUpdate::report() const {
    const std::lock_guard<std::mutex> lock(mutex_);
    if (pending_) {
        return std::nullopt;
    }
    return report_;
}

bool LastUpdate::pendingVerify() const {
    const std::lock_guard<std::mutex> lock(mutex_);
    return pending_;
}

void LastUpdate::confirm() {
    const std::lock_guard<std::mutex> lock(mutex_);
    pending_ = false;
}

void LastUpdate::ack() {
    const std::lock_guard<std::mutex> lock(mutex_);
    report_.reset();
    // Only the record this boot reported: an update may have saved its own since, just before its restart.
    const auto stored = records_.load();
    if (record_ && stored && stored->version == record_->version && stored->partition == record_->partition) {
        records_.clear();
    }
    record_.reset();
}

}  // namespace ota
