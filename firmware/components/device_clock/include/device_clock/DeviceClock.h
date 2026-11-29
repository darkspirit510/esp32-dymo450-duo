#pragma once

#include <cstdint>
#include <mutex>
#include <optional>

#include "device_clock/TimeSource.h"
#include "printer/Clock.h"

namespace device_clock {

/// The Device clock (spec §15): every device timestamp is uptime, and one per-boot offset (wall time − uptime)
/// turns it into UTC epoch ms when read, so a log line written before the first sync gets its real time
/// retroactively.
///
/// - Until NTP syncs, each browser value (the status poll's `now`) sets the offset, in arrival order.
/// - Each NTP sync sets it; from the first one on, browser time is ignored for the rest of the boot.
///
/// The HTTP server and the SNTP callback (lwIP's task) call in from their own tasks, so every call takes a mutex.
class DeviceClock {
public:
    explicit DeviceClock(
        const printer::Clock& uptime
    );

    void browserTime(int64_t epochMs);
    void ntpTime(int64_t epochMs);

    TimeSource source() const;
    /// `uptimeMs` as UTC epoch ms; nothing while there is no time source.
    std::optional<int64_t> wallMs(int64_t uptimeMs) const;
    /// Since the last NTP sync; nothing if NTP never synced this boot.
    std::optional<int64_t> msSinceNtpSync() const;

private:
    const printer::Clock& uptime_;
    mutable std::mutex mutex_;
    TimeSource source_ = TimeSource::None;
    int64_t offsetMs_ = 0;
    int64_t ntpSyncedAt_ = 0;
};

}  // namespace device_clock
