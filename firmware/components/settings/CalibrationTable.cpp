#include "settings/CalibrationTable.h"

#include <cstdlib>

#include "printer/MediaSlug.h"

namespace settings {

CalibrationTable::CalibrationTable(
    CalibrationStore& store
)
    : store_(store) {
    for (const auto& [media, offset] : store_.load()) {
        if (!check(media, offset) && offset != printer::CalibrationOffset{}) {
            offsets_[media] = offset;
        }
    }
}

std::optional<CalibrationRefusal> CalibrationTable::check(std::string_view media, printer::CalibrationOffset offset) {
    const auto printer = printer::MediaSlug::printerOf(media);
    if (!printer) {
        return CalibrationRefusal::UnknownMedia;
    }
    const bool tape = *printer == printer::Printer::Tape;
    const int limit = tape ? kMaxTapeDots : kMaxPaperDots;
    if (std::abs(offset.across) > limit || std::abs(offset.along) > limit || (tape && offset.along != 0)) {
        return CalibrationRefusal::OutOfRange;
    }
    return std::nullopt;
}

std::expected<void, CalibrationRefusal> CalibrationTable::set(const std::string& media,
                                                              printer::CalibrationOffset offset) {
    if (const auto refusal = check(media, offset)) {
        return std::unexpected(*refusal);
    }
    CalibrationOffsets saved;
    {
        const std::lock_guard<std::mutex> lock(mutex_);
        if (offset == printer::CalibrationOffset{}) {
            offsets_.erase(media);
        } else {
            offsets_[media] = offset;
        }
        saved = offsets_;
    }
    // The flash write happens outside the lock, so a job starting meanwhile doesn't wait for it. Only the HTTP
    // task writes, so saves never overtake each other.
    store_.save(saved);
    return {};
}

CalibrationOffsets CalibrationTable::all() const {
    const std::lock_guard<std::mutex> lock(mutex_);
    return offsets_;
}

printer::CalibrationOffset CalibrationTable::offsetFor(const std::string& media) const {
    const std::lock_guard<std::mutex> lock(mutex_);
    const auto found = offsets_.find(media);
    return found == offsets_.end() ? printer::CalibrationOffset{} : found->second;
}

}  // namespace settings
