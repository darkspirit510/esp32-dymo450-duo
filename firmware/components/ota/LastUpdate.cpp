#include "ota/LastUpdate.h"

namespace ota {

LastUpdate::LastUpdate(
    UpdateRecordStore& records,
    const std::string& runningPartition,
    bool pendingVerify
)
    : records_(records), pending_(pendingVerify) {
    if (const auto record = records_.load()) {
        const auto result = record->partition == runningPartition ? UpdateResult::Ok : UpdateResult::RolledBack;
        report_ = LastUpdateReport{result, record->version};
    }
}

std::optional<LastUpdateReport> LastUpdate::report() const {
    const std::lock_guard<std::mutex> lock(mutex_);
    if (pending_) {
        return std::nullopt;
    }
    return report_;
}

void LastUpdate::confirm() {
    const std::lock_guard<std::mutex> lock(mutex_);
    pending_ = false;
}

void LastUpdate::ack() {
    const std::lock_guard<std::mutex> lock(mutex_);
    report_.reset();
    records_.clear();
}

}  // namespace ota
