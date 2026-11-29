#pragma once

namespace device_clock {

/// Where the Device clock's wall time comes from this boot: `timeSource` in `GET /api/status`.
enum class TimeSource {
    None,
    Browser,
    Ntp,
};

}  // namespace device_clock
