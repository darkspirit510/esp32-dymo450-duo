#pragma once

#include <optional>
#include <string>

#include "settings/HostnameStore.h"

/// Keeps the hostname in memory and counts the saves, as NVS writes would be.
class MemoryHostnameStore : public settings::HostnameStore {
public:
    std::optional<std::string> load() override {
        return stored;
    }

    void save(const std::string& hostname) override {
        stored = hostname;
        saves++;
    }

    std::optional<std::string> stored;
    int saves = 0;
};
