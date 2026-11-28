#pragma once

#include <cstdarg>
#include <cstdio>
#include <string>

#include "esp_log.h"

/// Collects every ESP_LOG line, at every level, while it lives; the lines still reach stdout.
class LogCapture {
public:
    LogCapture() {
        text().clear();
        esp_log_level_set("*", ESP_LOG_VERBOSE);
        previous_ = esp_log_set_vprintf(&LogCapture::capture);
    }

    ~LogCapture() {
        esp_log_set_vprintf(previous_);
    }

    LogCapture(const LogCapture&) = delete;
    LogCapture& operator=(const LogCapture&) = delete;

    const std::string& lines() const {
        return text();
    }

private:
    static std::string& text() {
        static std::string captured;
        return captured;
    }

    static int capture(const char* format, va_list args) {
        va_list copy;
        va_copy(copy, args);
        char line[512];
        std::vsnprintf(line, sizeof(line), format, copy);
        va_end(copy);
        text() += line;
        return std::vprintf(format, args);
    }

    vprintf_like_t previous_ = nullptr;
};
