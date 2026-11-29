#pragma once

#include <string>

#include "http/NetworkInfo.h"
#include "http/NtpView.h"
#include "settings/LastMedia.h"

namespace http {

/// What one `GET /api/device` reports.
struct DeviceView {
    std::string version;
    /// The hostname Device setting, which mDNS announces as `<hostname>.local`.
    std::string hostname;
    NetworkInfo network;
    NtpView ntp;
    settings::LastMedia lastMedia;
};

}  // namespace http
