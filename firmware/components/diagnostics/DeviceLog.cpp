#include "diagnostics/DeviceLog.h"

#include <algorithm>
#include <array>
#include <cstdio>

#include "diagnostics/LogLineParser.h"

namespace diagnostics {

namespace {

/// A longer line without a line end is kept as it is, cut at this length.
constexpr size_t kMaxPending = 512;
/// The Wi-Fi stack's own tags stay at Info under Verbose logging: their Debug output is about the
/// connection handshake, which is no business of the Device log.
constexpr std::array<const char*, 5> kWifiTags = {"wifi", "wifi_init", "wpa", "net80211", "pp"};

/// The one installed Device log, which the ESP_LOG output hook forwards to.
DeviceLog* active = nullptr;

}  // namespace

DeviceLog::DeviceLog(
    std::span<uint8_t> storage,
    const printer::Clock& clock
)
    : ring_(storage), clock_(clock) {
    pending_.reserve(kMaxPending);
}

void DeviceLog::install() {
    const std::lock_guard<std::recursive_mutex> lock(mutex_);
    const vprintf_like_t previous = esp_log_set_vprintf(&DeviceLog::forward);
    // Installed twice, the hook must not end up forwarding to itself.
    if (previous != &DeviceLog::forward) {
        previous_ = previous;
    }
    active = this;
}

void DeviceLog::uninstall() {
    const std::lock_guard<std::recursive_mutex> lock(mutex_);
    if (active != this) {
        return;
    }
    esp_log_set_vprintf(previous_);
    active = nullptr;
}

void DeviceLog::setVerbose(bool verbose) {
    const std::lock_guard<std::recursive_mutex> lock(mutex_);
    verbose_ = verbose;
    esp_log_level_set("*", verbose ? ESP_LOG_DEBUG : ESP_LOG_INFO);
    if (verbose) {
        for (const char* tag : kWifiTags) {
            esp_log_level_set(tag, ESP_LOG_INFO);
        }
    }
}

bool DeviceLog::verbose() const {
    const std::lock_guard<std::recursive_mutex> lock(mutex_);
    return verbose_;
}

LogPage DeviceLog::readAfter(uint32_t after, const std::function<void(const LogEntry&)>& visit) const {
    const std::lock_guard<std::recursive_mutex> lock(mutex_);
    inside_ = true;
    const LogPage page = ring_.readAfter(after, visit);
    inside_ = false;
    return page;
}

int DeviceLog::forward(const char* format, va_list args) {
    DeviceLog* log = active;
    if (log == nullptr) {
        return std::vprintf(format, args);
    }
    va_list copy;
    va_copy(copy, args);
    log->capture(format, copy);
    va_end(copy);
    const vprintf_like_t previous = log->previous_;
    if (previous == nullptr) {
        return std::vprintf(format, args);
    }
    return previous(format, args);
}

void DeviceLog::capture(const char* format, va_list args) {
    const std::lock_guard<std::recursive_mutex> lock(mutex_);
    if (inside_) {
        return;
    }
    inside_ = true;
    // Formatted under the lock into a buffer of its own, so a logging task's stack pays nothing extra.
    static std::array<char, kMaxPending> chunk;
    const int written = std::vsnprintf(chunk.data(), chunk.size(), format, args);
    if (written > 0) {
        pending_.append(chunk.data(), std::min(static_cast<size_t>(written), chunk.size() - 1));
        keepLines();
    }
    inside_ = false;
}

void DeviceLog::keepLines() {
    const LogLevel lowest = verbose_ ? LogLevel::Debug : LogLevel::Info;
    while (true) {
        size_t end = pending_.find('\n');
        if (end == std::string::npos) {
            if (pending_.size() < kMaxPending) {
                return;
            }
            end = pending_.size();
        }
        const ParsedLogLine line = LogLineParser::parse(std::string_view(pending_).substr(0, end));
        if (line.level <= lowest) {
            ring_.append(clock_.nowMs(), line.level, line.tag, line.msg);
        }
        pending_.erase(0, std::min(end + 1, pending_.size()));
    }
}

}  // namespace diagnostics
