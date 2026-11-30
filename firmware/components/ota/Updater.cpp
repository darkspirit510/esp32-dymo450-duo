#include "ota/Updater.h"

namespace ota {

Updater::Updater(
    UpdateGate& gate,
    UpdateRecordStore& records,
    Restart& restart,
    ImageRules rules
)
    : gate_(gate), records_(records), restart_(restart), rules_(std::move(rules)) {}

bool Updater::reserve() {
    if (!gate_.tryHold()) {
        return false;
    }
    const std::lock_guard<std::mutex> lock(mutex_);
    progress_ = OtaProgress{};
    progress_.state = OtaState::Downloading;
    return true;
}

std::expected<void, OtaError> Updater::run(ImageStream& stream) {
    const auto image = stream.open();
    if (!image) {
        return fail(stream, image.error());
    }
    // Before anything reaches flash: full-flash.bin, another project or another chip stops here.
    if (!rules_.accepts(*image)) {
        return fail(stream, OtaError::WrongImage);
    }
    if (const auto written = write(stream); !written) {
        return fail(stream, written.error());
    }
    set(OtaState::Verifying, stream.done(), stream.total());
    const auto partition = stream.finish();
    if (!partition) {
        return fail(stream, partition.error());
    }
    // The boot partition is set: from here the next boot runs the new image, or rolls back to this one.
    records_.save(UpdateRecord{image->version, *partition});
    set(OtaState::Restarting, stream.done(), stream.total());
    restart_.request();
    return {};
}

void Updater::abandon(OtaError error) {
    {
        const std::lock_guard<std::mutex> lock(mutex_);
        progress_ = OtaProgress{};
        progress_.error = error;
    }
    gate_.release();
}

OtaProgress Updater::progress() const {
    const std::lock_guard<std::mutex> lock(mutex_);
    return progress_;
}

std::expected<void, OtaError> Updater::write(ImageStream& stream) {
    while (true) {
        set(OtaState::Downloading, stream.done(), stream.total());
        const auto complete = stream.next();
        if (!complete) {
            return std::unexpected(complete.error());
        }
        if (*complete) {
            return {};
        }
    }
}

std::expected<void, OtaError> Updater::fail(ImageStream& stream, OtaError error) {
    stream.abort();
    {
        const std::lock_guard<std::mutex> lock(mutex_);
        progress_ = OtaProgress{};
        progress_.error = error;
    }
    gate_.release();
    return std::unexpected(error);
}

void Updater::set(OtaState state, size_t done, size_t total) {
    const std::lock_guard<std::mutex> lock(mutex_);
    progress_.state = state;
    progress_.done = done;
    progress_.total = total;
}

}  // namespace ota
