#pragma once

#include "settings/CalibrationOffsets.h"
#include "settings/CalibrationStore.h"

/// Keeps the Calibration offsets in memory and counts the saves, as NVS writes would be.
class MemoryCalibrationStore : public settings::CalibrationStore {
public:
    settings::CalibrationOffsets load() override {
        return stored;
    }

    void save(const settings::CalibrationOffsets& offsets) override {
        stored = offsets;
        saves++;
    }

    settings::CalibrationOffsets stored;
    int saves = 0;
};
