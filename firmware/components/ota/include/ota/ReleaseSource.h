#pragma once

#include <optional>

#include "ota/ReleaseReply.h"

namespace ota {

/// `GET api.github.com/repos/<repo>/releases/latest`, unauthenticated: esp_http_client on the device.
class ReleaseSource {
public:
    virtual ~ReleaseSource() = default;

    /// Nothing when GitHub could not be reached at all (DNS, TLS, timeout).
    virtual std::optional<ReleaseReply> latest() = 0;
};

}  // namespace ota
