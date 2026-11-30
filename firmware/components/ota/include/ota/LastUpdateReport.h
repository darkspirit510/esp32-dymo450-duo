#pragma once

#include <string>

#include "ota/UpdateResult.h"

namespace ota {

/// `lastUpdate` in the status poll: how the last update ended, and the Version it set out to boot.
struct LastUpdateReport {
    UpdateResult result = UpdateResult::Ok;
    std::string version;
};

}  // namespace ota
