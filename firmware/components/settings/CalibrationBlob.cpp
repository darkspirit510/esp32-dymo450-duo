#include "settings/CalibrationBlob.h"

#include <string>

namespace settings {

namespace {

constexpr uint8_t kVersion = 1;

}  // namespace

std::vector<uint8_t> CalibrationBlob::encode(const CalibrationOffsets& offsets) {
    std::vector<uint8_t> blob = {kVersion};
    for (const auto& [media, offset] : offsets) {
        blob.push_back(static_cast<uint8_t>(media.size()));
        blob.insert(blob.end(), media.begin(), media.end());
        // Both fit a signed byte: at most ±35 dots.
        blob.push_back(static_cast<uint8_t>(static_cast<int8_t>(offset.across)));
        blob.push_back(static_cast<uint8_t>(static_cast<int8_t>(offset.along)));
    }
    return blob;
}

CalibrationOffsets CalibrationBlob::decode(std::span<const uint8_t> blob) {
    CalibrationOffsets offsets;
    if (blob.empty() || blob[0] != kVersion) {
        return {};
    }
    size_t at = 1;
    while (at < blob.size()) {
        const size_t length = blob[at++];
        if (at + length + 2 > blob.size()) {
            return {};
        }
        std::string media(blob.begin() + static_cast<std::ptrdiff_t>(at),
                          blob.begin() + static_cast<std::ptrdiff_t>(at + length));
        at += length;
        printer::CalibrationOffset offset;
        offset.across = static_cast<int8_t>(blob[at++]);
        offset.along = static_cast<int8_t>(blob[at++]);
        offsets[std::move(media)] = offset;
    }
    return offsets;
}

}  // namespace settings
