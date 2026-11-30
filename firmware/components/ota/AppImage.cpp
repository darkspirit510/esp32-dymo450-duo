#include "ota/AppImage.h"

namespace ota {

namespace {

/// esp_image_header_t.magic.
constexpr uint8_t kImageMagic = 0xE9;
/// esp_image_header_t.chip_id, little-endian.
constexpr size_t kChipIdAt = 12;
/// esp_app_desc_t follows the image header (24 bytes) and the first segment's header (8 bytes).
constexpr size_t kDescriptorAt = 32;
constexpr uint32_t kDescriptorMagic = 0xABCD5432;
constexpr size_t kVersionAt = kDescriptorAt + 16;
constexpr size_t kProjectNameAt = kDescriptorAt + 48;
constexpr size_t kTextBytes = 32;

uint32_t littleEndian32(std::span<const uint8_t> bytes, size_t at) {
    return static_cast<uint32_t>(bytes[at]) | static_cast<uint32_t>(bytes[at + 1]) << 8 |
           static_cast<uint32_t>(bytes[at + 2]) << 16 | static_cast<uint32_t>(bytes[at + 3]) << 24;
}

/// A NUL-padded text field; one that fills all its bytes has no NUL.
std::string text(std::span<const uint8_t> bytes, size_t at) {
    std::string value;
    for (size_t i = at; i < at + kTextBytes && bytes[i] != 0; i++) {
        value.push_back(static_cast<char>(bytes[i]));
    }
    return value;
}

}  // namespace

std::optional<AppImage> AppImage::read(std::span<const uint8_t> start) {
    if (start.size() < kHeaderBytes || start[0] != kImageMagic) {
        return std::nullopt;
    }
    if (littleEndian32(start, kDescriptorAt) != kDescriptorMagic) {
        return std::nullopt;
    }
    AppImage image;
    image.chipId = static_cast<uint16_t>(start[kChipIdAt] | start[kChipIdAt + 1] << 8);
    image.version = text(start, kVersionAt);
    image.projectName = text(start, kProjectNameAt);
    return image;
}

}  // namespace ota
