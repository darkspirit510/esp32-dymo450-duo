#pragma once

#include <cstdarg>
#include <cstdint>
#include <functional>
#include <mutex>
#include <span>
#include <string>

#include "diagnostics/LogEntry.h"
#include "diagnostics/LogPage.h"
#include "diagnostics/LogRing.h"
#include "esp_log.h"
#include "printer/Clock.h"

namespace diagnostics {

/// The Device log (spec §13): every ESP_LOG line, captured through `esp_log_set_vprintf` and still passed on
/// to the previous output (the UART, so `scripts/monitor` works). Info and above by default; Verbose logging
/// switches to Debug until it is turned off or the device reboots, and is never saved.
///
/// It only sees what ESP_LOG prints, so whatever never reaches the log (the Wi-Fi password, request bodies)
/// never reaches the Device log either. Lines are stamped with uptime only (spec §15).
///
/// Any task may log, so every call takes a recursive mutex; a line logged from inside a read (same task)
/// goes to the UART only instead of deadlocking.
class DeviceLog {
public:
    DeviceLog(
        std::span<uint8_t> storage,
        const printer::Clock& clock
    );

    /// Becomes the ESP_LOG output. One Device log at a time.
    void install();
    /// Hands the output back to what was there before install().
    void uninstall();

    /// Debug while on (the Wi-Fi stack's tags stay at Info), Info and above while off.
    void setVerbose(bool verbose);
    bool verbose() const;

    /// Visits every kept line after sequence number `after`, oldest first, under the log's lock.
    LogPage readAfter(uint32_t after, const std::function<void(const LogEntry&)>& visit) const;

private:
    static int forward(const char* format, va_list args);
    void capture(const char* format, va_list args);
    void keepLines();

    LogRing ring_;
    const printer::Clock& clock_;
    vprintf_like_t previous_ = nullptr;
    bool verbose_ = false;
    /// Set while this log is busy (appending or being read), so a nested line is not kept.
    mutable bool inside_ = false;
    /// Text since the last line end: ESP_LOG may print one line in several pieces.
    std::string pending_;
    mutable std::recursive_mutex mutex_;
};

}  // namespace diagnostics
