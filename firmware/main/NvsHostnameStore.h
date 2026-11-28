#pragma once

#include <optional>
#include <string>

#include "settings/HostnameStore.h"

/// The hostname in the `device` NVS namespace (key `hostname`), so Forget Wi-Fi and OTA leave it alone.
class NvsHostnameStore : public settings::HostnameStore {
public:
    std::optional<std::string> load() override;
    void save(const std::string& hostname) override;
};
