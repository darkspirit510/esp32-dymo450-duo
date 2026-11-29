#pragma once

#include <string_view>

#include "diagnostics/ParsedLogLine.h"

namespace diagnostics {

/// Reads a formatted ESP_LOG line, `I (1234) tag: message`, colour codes and line end stripped. The timestamp
/// is dropped: the Device log stamps each line with its own uptime.
class LogLineParser {
public:
    /// A line in no ESP_LOG shape is kept whole, at Info, without a tag.
    static ParsedLogLine parse(std::string_view line);
};

}  // namespace diagnostics
