#pragma once

#include <optional>

#include "network/WifiCredentials.h"

namespace network {

/// Where the home Wi-Fi credentials persist: their own NVS namespace, which Forget Wi-Fi and the Wi-Fi reset
/// clear and nothing else touches. The Wi-Fi driver itself keeps its configuration in RAM only.
class CredentialStore {
public:
    virtual ~CredentialStore() = default;

    /// Nothing stored means first start, or a Wi-Fi reset since: Setup mode.
    virtual std::optional<WifiCredentials> load() = 0;
    virtual void save(const WifiCredentials& credentials) = 0;
    virtual void clear() = 0;
};

}  // namespace network
