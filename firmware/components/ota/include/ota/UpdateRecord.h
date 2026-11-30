#pragma once

#include <string>

namespace ota {

/// What an update set out to boot, stored in NVS before the restart.
struct UpdateRecord {
    /// The new image's Version.
    std::string version;
    /// The app slot it was written to (`ota_0`, `ota_1`).
    std::string partition;
};

}  // namespace ota
