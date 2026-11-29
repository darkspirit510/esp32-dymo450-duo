#pragma once

#include <cstdint>

namespace diagnostics {

/// The ESP_LOG levels E/W/I/D/V, most severe first; sent as `error` … `verbose`.
enum class LogLevel : uint8_t {
    Error,
    Warn,
    Info,
    Debug,
    Verbose,
};

}  // namespace diagnostics
