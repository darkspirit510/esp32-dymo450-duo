#pragma once

#include <optional>

#include "network/CredentialStore.h"
#include "network/WifiCredentials.h"

/// The home Wi-Fi credentials in the `wifi` NVS namespace (keys `ssid`, `password`). OTA leaves them alone;
/// Forget Wi-Fi and the Wi-Fi reset erase the namespace. The password is never logged.
class NvsCredentialStore : public network::CredentialStore {
public:
    std::optional<network::WifiCredentials> load() override;
    void save(const network::WifiCredentials& credentials) override;
    void clear() override;
};
