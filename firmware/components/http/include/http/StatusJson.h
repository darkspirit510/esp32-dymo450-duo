#pragma once

#include <string>

#include "http/StatusView.h"

namespace http {

/// The body of `GET /api/status`.
///
/// `time`, `timeSource`, `update`, `ota` and `lastUpdate` are always present, `null` where nothing is known.
class StatusJson {
public:
    static std::string build(const StatusView& view);
    /// The `update` object alone, as `POST /api/ota/check` answers it.
    static std::string update(const ota::UpdateInfo& update);
};

}  // namespace http
