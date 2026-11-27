#pragma once

#include "settings/LastMedia.h"
#include "settings/LastMediaStore.h"

/// Keeps the Last printed Media in memory, as NVS would.
class MemoryLastMediaStore : public settings::LastMediaStore {
public:
    settings::LastMedia load() override {
        return stored;
    }

    void save(const settings::LastMedia& lastMedia) override {
        stored = lastMedia;
    }

    settings::LastMedia stored;
};
