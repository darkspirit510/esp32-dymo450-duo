#include "settings/CalibrationTable.h"

#include <algorithm>
#include <cstdlib>

namespace settings {

namespace {

constexpr std::string_view kTapePrefix = "tape-";
constexpr std::string_view kPaperPrefix = "paper-";
/// The print API's slug limit; NVS keeps the whole table as one blob, so a slug can be longer than a key.
constexpr size_t kMaxSlug = 32;

bool isSlugCharacter(char c) {
    return (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c == '-';
}

}  // namespace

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

std::optional<printer::Printer> CalibrationTable::printerOf(std::string_view media) {
    if (media.size() > kMaxSlug || !std::all_of(media.begin(), media.end(), isSlugCharacter)) {
        return std::nullopt;
    }
    if (media.starts_with(kTapePrefix) && media.size() > kTapePrefix.size()) {
        return printer::Printer::Tape;
    }
    if (media.starts_with(kPaperPrefix) && media.size() > kPaperPrefix.size()) {
        return printer::Printer::Label;
    }
    return std::nullopt;
}

std::optional<CalibrationRefusal> CalibrationTable::check(std::string_view media, printer::CalibrationOffset offset) {
    const auto printer = printerOf(media);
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
    const std::lock_guard<std::mutex> lock(mutex_);
    if (offset == printer::CalibrationOffset{}) {
        offsets_.erase(media);
    } else {
        offsets_[media] = offset;
    }
    store_.save(offsets_);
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
