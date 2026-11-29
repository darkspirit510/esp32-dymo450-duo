#pragma once

#include <array>
#include <cstddef>
#include <cstdint>
#include <functional>
#include <span>
#include <string_view>

#include "diagnostics/LogEntry.h"
#include "diagnostics/LogLevel.h"
#include "diagnostics/LogPage.h"

namespace diagnostics {

/// The Device log's storage: variable-length lines in one fixed byte buffer (PSRAM on the device), oldest
/// dropped first. Each line gets the next sequence number, from 1. Not thread-safe; DeviceLog locks around it.
class LogRing {
public:
    static constexpr size_t kMaxTag = 31;
    static constexpr size_t kMaxMessage = 400;

    explicit LogRing(
        std::span<uint8_t> storage
    );

    /// Keeps the line, cutting a longer tag or message to fit, and drops the oldest lines to make room.
    void append(int64_t uptimeMs, LogLevel level, std::string_view tag, std::string_view msg);
    /// Visits every kept line after sequence number `after`, oldest first.
    LogPage readAfter(uint32_t after, const std::function<void(const LogEntry&)>& visit) const;

private:
    struct Header {
        uint32_t seq;
        int64_t uptimeMs;
        uint8_t level;
        uint8_t tagLength;
        uint16_t msgLength;
    };

    static constexpr size_t kHeaderBytes = 16;

    void write(size_t at, const void* from, size_t count);
    void read(size_t at, void* into, size_t count) const;
    Header headerAt(size_t at) const;
    void dropOldest();

    std::span<uint8_t> storage_;
    /// Where the oldest kept line starts, and how many bytes the kept lines take.
    size_t start_ = 0;
    size_t used_ = 0;
    uint32_t oldestSeq_ = 1;
    uint32_t nextSeq_ = 1;
    /// A line copied out whole, for the views a read hands out.
    mutable std::array<char, kMaxTag + kMaxMessage> scratch_{};
};

}  // namespace diagnostics
