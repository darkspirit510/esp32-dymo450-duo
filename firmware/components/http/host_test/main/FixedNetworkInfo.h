#pragma once

#include "http/NetworkInfo.h"
#include "http/NetworkInfoSource.h"

/// A station on a documentation network with dummy values.
class FixedNetworkInfo : public http::NetworkInfoSource {
public:
    http::NetworkInfo read() override {
        return info;
    }

    http::NetworkInfo info{"dymo", "192.0.2.10", "ExampleWifi", -58, "00:00:5e:00:53:01"};
};
