#pragma once

#include "settings/LastMedia.h"
#include "settings/LastMediaStore.h"

/// Keeps the Last printed Media in memory and counts the saves, as NVS writes would be.
class MemoryLastMediaStore : public settings::LastMediaStore {
public:
    settings::LastMedia load() override {
        return stored;
    }

    void save(const settings::LastMedia& lastMedia) override {
        stored = lastMedia;
        saves++;
    }

    settings::LastMedia stored;
    int saves = 0;
};
