#pragma once

#include <string>

#include "http/DeviceView.h"

namespace http {

/// The body of `GET /api/device`. `ntp` carries its empty values until the Device clock slice fills it;
/// `lastMedia` leaves out each field nothing was recorded for.
class DeviceJson {
public:
    static std::string build(const DeviceView& view);
};

}  // namespace http
