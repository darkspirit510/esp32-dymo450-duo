#pragma once

#include <optional>
#include <string>

#include "settings/NtpServerStore.h"

/// Keeps the NTP server in memory and counts the saves, as NVS writes would be.
class MemoryNtpServerStore : public settings::NtpServerStore {
public:
    std::optional<std::string> load() override {
        return stored;
    }

    void save(const std::string& server) override {
        stored = server;
        saves++;
    }

    std::optional<std::string> stored;
    int saves = 0;
};
