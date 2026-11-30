#pragma once

#include "settings/CalibrationOffsets.h"
#include "settings/CalibrationStore.h"

/// The Calibration offsets in their own NVS namespace, so OTA and Forget Wi-Fi leave them alone.
/// One blob under the key `offsets` (see CalibrationBlob), since slugs are longer than NVS keys.
class NvsCalibrationStore : public settings::CalibrationStore {
public:
    settings::CalibrationOffsets load() override;
    void save(const settings::CalibrationOffsets& offsets) override;
};
