#pragma once

#include "http/NetworkInfo.h"
#include "http/NetworkInfoSource.h"

/// The Wi-Fi station's details from esp_netif and esp_wifi: IP, SSID and RSSI while it is connected, and the MAC.
class NetifNetworkInfo : public http::NetworkInfoSource {
public:
    http::NetworkInfo read() override;
};
