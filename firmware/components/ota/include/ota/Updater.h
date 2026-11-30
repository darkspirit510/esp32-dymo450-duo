#pragma once

#include <expected>
#include <mutex>

#include "ota/ImageRules.h"
#include "ota/ImageStream.h"
#include "ota/OtaError.h"
#include "ota/OtaProgress.h"
#include "ota/Restart.h"
#include "ota/UpdateGate.h"
#include "ota/UpdateRecordStore.h"

namespace ota {

/// The one update path for both an upload and the GitHub pull: check the app descriptor before any flash write,
/// write, verify, make the new slot the boot partition, store the target Version, restart. Any failure before the
/// boot partition is set leaves the running app untouched and drops `busy` again.
///
/// `reserve()` and `run()` are separate so the HTTP reply can say `busy` at once while an install runs on its own
/// task. `progress()` may be read from another task while `run()` goes on.
class Updater {
public:
    Updater(
        UpdateGate& gate,
        UpdateRecordStore& records,
        Restart& restart,
        ImageRules rules
    );

    /// Holds `busy` for an update; false while a job waits or runs, or another update holds it.
    bool reserve();
    /// Runs the update reserved before. On success the device restarts with `busy` still held.
    std::expected<void, OtaError> run(ImageStream& stream);
    /// Gives up an update reserved before without running it, reporting `error`.
    void abandon(OtaError error);
    OtaProgress progress() const;

private:
    std::expected<void, OtaError> write(ImageStream& stream);
    std::expected<void, OtaError> fail(ImageStream& stream, OtaError error);
    void set(OtaState state, size_t done, size_t total);

    UpdateGate& gate_;
    UpdateRecordStore& records_;
    Restart& restart_;
    ImageRules rules_;
    mutable std::mutex mutex_;
    OtaProgress progress_;
};

}  // namespace ota
