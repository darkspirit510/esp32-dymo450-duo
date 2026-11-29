#include "device_clock/DeviceClock.h"

namespace device_clock {

DeviceClock::DeviceClock(
    const printer::Clock& uptime
)
    : uptime_(uptime) {}

void DeviceClock::browserTime(int64_t epochMs) {
    const std::lock_guard<std::mutex> lock(mutex_);
    if (source_ == TimeSource::Ntp) {
        return;
    }
    offsetMs_ = epochMs - uptime_.nowMs();
    source_ = TimeSource::Browser;
}

void DeviceClock::ntpTime(int64_t epochMs) {
    const std::lock_guard<std::mutex> lock(mutex_);
    const int64_t now = uptime_.nowMs();
    offsetMs_ = epochMs - now;
    ntpSyncedAt_ = now;
    source_ = TimeSource::Ntp;
}

TimeSource DeviceClock::source() const {
    const std::lock_guard<std::mutex> lock(mutex_);
    return source_;
}

std::optional<int64_t> DeviceClock::wallMs(int64_t uptimeMs) const {
    const std::lock_guard<std::mutex> lock(mutex_);
    if (source_ == TimeSource::None) {
        return std::nullopt;
    }
    return uptimeMs + offsetMs_;
}

std::optional<int64_t> DeviceClock::msSinceNtpSync() const {
    const std::lock_guard<std::mutex> lock(mutex_);
    if (source_ != TimeSource::Ntp) {
        return std::nullopt;
    }
    return uptime_.nowMs() - ntpSyncedAt_;
}

}  // namespace device_clock
