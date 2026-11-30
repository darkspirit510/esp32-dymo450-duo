#pragma once

namespace ota {

/// `lastUpdate.result` in the status poll.
enum class UpdateResult {
    Ok,
    RolledBack,
};

}  // namespace ota
