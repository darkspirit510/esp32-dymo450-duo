#pragma once

#include <cstdint>
#include <optional>
#include <string>

namespace ota {

/// The cached update check, as `update` in the status poll.
struct UpdateInfo {
    /// The latest release is newer than the running Version.
    bool available = false;
    /// The latest release's count (`150` for tag `v150`); nothing with no published release.
    std::optional<std::string> latest;
    /// Seconds since the last check that got an answer; nothing before the first.
    std::optional<int64_t> checkedAgoS;
};

}  // namespace ota
