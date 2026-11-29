#pragma once

#include <string_view>

#include "diagnostics/LogLevel.h"

namespace diagnostics {

/// One formatted ESP_LOG line split up; the views point into the parsed text.
struct ParsedLogLine {
    LogLevel level = LogLevel::Info;
    std::string_view tag;
    std::string_view msg;
};

}  // namespace diagnostics
