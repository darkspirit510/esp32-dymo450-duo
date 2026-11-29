#pragma once

#include <cstdarg>
#include <cstdio>
#include <string>

#include "esp_log.h"

/// Stands in for the UART console: installed as the log output before the Device log, it collects what the
/// Device log passes on, then restores the real output.
class UartSpy {
public:
    UartSpy() {
        text().clear();
        previous_ = esp_log_set_vprintf(&UartSpy::capture);
    }

    ~UartSpy() {
        esp_log_set_vprintf(previous_);
    }

    UartSpy(const UartSpy&) = delete;
    UartSpy& operator=(const UartSpy&) = delete;

    const std::string& lines() const {
        return text();
    }

private:
    static std::string& text() {
        static std::string captured;
        return captured;
    }

    static int capture(const char* format, va_list args) {
        char line[512];
        const int written = std::vsnprintf(line, sizeof(line), format, args);
        text() += line;
        return written;
    }

    vprintf_like_t previous_ = nullptr;
};
