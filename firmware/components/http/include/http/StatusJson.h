#pragma once

#include <string>

#include "http/StatusView.h"

namespace http {

/// The body of `GET /api/status`.
///
/// `time`, `timeSource`, `update`, `ota` and `lastUpdate` are always present, with their empty values until
/// the clock and OTA slices fill them, so the page can read the same shape from the first version on.
class StatusJson {
public:
    static std::string build(const StatusView& view);
};

}  // namespace http
