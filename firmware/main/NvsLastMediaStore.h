#pragma once

#include "settings/LastMedia.h"
#include "settings/LastMediaStore.h"

/// The Last printed Media in its own NVS namespace, so OTA and Forget Wi-Fi leave it alone.
/// Keys: `label` and `tape` (slugs), `tapeType` and `latest` (0 label, 1 tape); a missing key is "not recorded".
class NvsLastMediaStore : public settings::LastMediaStore {
public:
    settings::LastMedia load() override;
    void save(const settings::LastMedia& lastMedia) override;
};
