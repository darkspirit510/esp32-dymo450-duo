#pragma once

#include "http/NetworkInfo.h"
#include "http/NetworkInfoSource.h"

/// The Wi-Fi station's details from esp_netif and esp_wifi. Until the Wi-Fi slice brings the station up,
/// only the MAC and the default hostname are known.
class NetifNetworkInfo : public http::NetworkInfoSource {
public:
    static constexpr const char* kDefaultHostname = "dymo";

    http::NetworkInfo read() override;
};
