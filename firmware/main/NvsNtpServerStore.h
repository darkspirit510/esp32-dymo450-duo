#pragma once

#include <optional>
#include <string>

#include "settings/NtpServerStore.h"

/// The NTP server in the `device` NVS namespace (key `ntpServer`), so Forget Wi-Fi and OTA leave it alone.
class NvsNtpServerStore : public settings::NtpServerStore {
public:
    std::optional<std::string> load() override;
    void save(const std::string& server) override;
};
