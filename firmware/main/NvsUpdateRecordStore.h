#pragma once

#include <optional>

#include "ota/UpdateRecordStore.h"

/// The last update's target in the `ota` NVS namespace (keys `version` and `partition`), kept until acknowledged.
class NvsUpdateRecordStore : public ota::UpdateRecordStore {
public:
    std::optional<ota::UpdateRecord> load() override;
    void save(const ota::UpdateRecord& record) override;
    void clear() override;
};
