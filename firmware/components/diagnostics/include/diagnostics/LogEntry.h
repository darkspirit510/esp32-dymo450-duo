#pragma once

#include <cstdint>
#include <string_view>

#include "diagnostics/LogLevel.h"

namespace diagnostics {

/// One Device log line as a read hands it out. `tag` and `msg` point into the ring's scratch space and are
/// only valid during the visit.
struct LogEntry {
    uint32_t seq = 0;
    int64_t uptimeMs = 0;
    LogLevel level = LogLevel::Info;
    std::string_view tag;
    std::string_view msg;
};

}  // namespace diagnostics
