#pragma once

#include <optional>

#include "ota/UpdateRecordStore.h"

/// Keeps the UpdateRecord in memory, as NVS would across a restart.
class MemoryUpdateRecordStore : public ota::UpdateRecordStore {
public:
    std::optional<ota::UpdateRecord> load() override {
        return stored;
    }

    void save(const ota::UpdateRecord& record) override {
        stored = record;
    }

    void clear() override {
        stored.reset();
    }

    std::optional<ota::UpdateRecord> stored;
};
