#pragma once

#include <optional>
#include <string>

#include "http/NtpInfoSource.h"

/// The server SNTP reports in use; nothing (SNTP not running) until a test sets one.
class FixedNtpInfo : public http::NtpInfoSource {
public:
    std::optional<std::string> serverInUse() override {
        return inUse;
    }

    std::optional<std::string> inUse;
};
