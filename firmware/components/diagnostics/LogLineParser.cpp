#include "diagnostics/LogLineParser.h"

#include <optional>

namespace diagnostics {

namespace {

/// Drops an ANSI colour sequence (`ESC [ … m`) at the front.
std::string_view withoutLeadingColour(std::string_view text) {
    if (!text.starts_with("\033[")) {
        return text;
    }
    const size_t end = text.find('m');
    return end == std::string_view::npos ? text : text.substr(end + 1);
}

/// Drops the line end and a trailing colour reset.
std::string_view withoutTrailer(std::string_view text) {
    while (!text.empty() && (text.back() == '\n' || text.back() == '\r')) {
        text.remove_suffix(1);
    }
    if (text.ends_with("\033[0m")) {
        text.remove_suffix(4);
    }
    return text;
}

std::optional<LogLevel> levelOf(char letter) {
    switch (letter) {
        case 'E':
            return LogLevel::Error;
        case 'W':
            return LogLevel::Warn;
        case 'I':
            return LogLevel::Info;
        case 'D':
            return LogLevel::Debug;
        case 'V':
            return LogLevel::Verbose;
        default:
            return std::nullopt;
    }
}

}  // namespace

ParsedLogLine LogLineParser::parse(std::string_view line) {
    const std::string_view text = withoutTrailer(withoutLeadingColour(line));
    ParsedLogLine parsed;
    parsed.msg = text;
    // `L (timestamp) tag: message`
    if (text.size() < 4 || text[1] != ' ' || text[2] != '(') {
        return parsed;
    }
    const auto level = levelOf(text[0]);
    const size_t close = text.find(") ", 3);
    if (!level || close == std::string_view::npos) {
        return parsed;
    }
    const std::string_view rest = text.substr(close + 2);
    // The tag ends at the first colon: usually `tag: message`, but the Wi-Fi blob writes `wifi:message`.
    const size_t colon = rest.find(':');
    if (colon == std::string_view::npos || colon == 0 || rest.substr(0, colon).find(' ') != std::string_view::npos) {
        return parsed;
    }
    parsed.level = *level;
    parsed.tag = rest.substr(0, colon);
    std::string_view msg = rest.substr(colon + 1);
    if (msg.starts_with(' ')) {
        msg.remove_prefix(1);
    }
    parsed.msg = msg;
    return parsed;
}

}  // namespace diagnostics
