#pragma once

#include <string>

#include "http/NetworkInfo.h"
#include "settings/LastMedia.h"

namespace http {

/// What one `GET /api/device` reports.
struct DeviceView {
    std::string version;
    NetworkInfo network;
    settings::LastMedia lastMedia;
};

}  // namespace http
