#pragma once

#include <optional>

#include "ota/UpdateRecord.h"

namespace ota {

/// Keeps the UpdateRecord across the restart: NVS on the device.
class UpdateRecordStore {
public:
    virtual ~UpdateRecordStore() = default;

    virtual std::optional<UpdateRecord> load() = 0;
    virtual void save(const UpdateRecord& record) = 0;
    virtual void clear() = 0;
};

}  // namespace ota
