#pragma once

#include <cstddef>
#include <optional>

#include "http/ApiResponse.h"
#include "http/BodyReader.h"
#include "http/Installer.h"
#include "http/UpdateStatusSource.h"
#include "ota/FlashTarget.h"
#include "ota/LastUpdate.h"
#include "ota/UpdateCheck.h"
#include "ota/Updater.h"

namespace http {

/// `POST /api/ota/upload`, `/check`, `/install` and `/ack`, free of esp_http_server. Upload and install share the
/// Updater, so both check the app descriptor before any flash write and end in the same verify, reboot and
/// self-test path. Both are refused while busy, or while the running app awaits its own self-test, and set busy
/// themselves.
class OtaApi : public UpdateStatusSource {
public:
    OtaApi(
        ota::Updater& updater,
        ota::UpdateCheck& check,
        ota::LastUpdate& lastUpdate,
        ota::FlashTarget& flash,
        Installer& installer
    );

    /// The raw image in the body, written while it arrives: `202 {}`, then the device restarts. `busy` and
    /// `too-large` are answered before the body is read.
    ApiResponse upload(size_t contentLength, BodyReader& body);
    /// Check now: the `update` object, or `ota-no-internet`.
    ApiResponse check();
    /// Pulls the latest release found by the last check on its own task: `202 {}`; progress shows in the status
    /// poll. `bad-request` when no release is known.
    ApiResponse install();
    /// Clears `lastUpdate`.
    ApiResponse ack();

    ota::UpdateInfo update() const override;
    ota::OtaProgress progress() const override;
    std::optional<ota::LastUpdateReport> lastUpdate() const override;

private:
    ota::Updater& updater_;
    ota::UpdateCheck& check_;
    ota::LastUpdate& lastUpdate_;
    ota::FlashTarget& flash_;
    Installer& installer_;
};

}  // namespace http
