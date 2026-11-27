#pragma once

#include "settings/LastMedia.h"

namespace settings {

/// Where the Last printed Media persists: NVS on the device, memory in tests.
class LastMediaStore {
public:
    virtual ~LastMediaStore() = default;

    /// What was stored, or an empty LastMedia.
    virtual LastMedia load() = 0;
    virtual void save(const LastMedia& lastMedia) = 0;
};

}  // namespace settings
