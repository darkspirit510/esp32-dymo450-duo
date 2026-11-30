#pragma once

#include <optional>

#include "ota/LastUpdateReport.h"
#include "ota/OtaProgress.h"
#include "ota/UpdateInfo.h"

namespace http {

/// What the status poll reports about updates: the cached check, the running update and the last outcome.
class UpdateStatusSource {
public:
    virtual ~UpdateStatusSource() = default;

    virtual ota::UpdateInfo update() const = 0;
    virtual ota::OtaProgress progress() const = 0;
    virtual std::optional<ota::LastUpdateReport> lastUpdate() const = 0;
};

}  // namespace http
