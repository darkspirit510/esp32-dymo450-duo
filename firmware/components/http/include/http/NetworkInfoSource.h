#pragma once

#include "http/NetworkInfo.h"

namespace http {

/// Reads the station's network details when `GET /api/device` asks: esp_netif and esp_wifi on the device.
class NetworkInfoSource {
public:
    virtual ~NetworkInfoSource() = default;

    virtual NetworkInfo read() = 0;
};

}  // namespace http
