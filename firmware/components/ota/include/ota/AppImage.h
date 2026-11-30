#pragma once

#include <cstddef>
#include <cstdint>
#include <optional>
#include <span>
#include <string>

namespace ota {

/// What the start of a firmware image says about it: the image header's chip and the app descriptor's project and
/// Version. Read before anything is written to flash.
struct AppImage {
    /// The image header, the first segment's header and the app descriptor.
    static constexpr size_t kHeaderBytes = 24 + 8 + 256;

    uint16_t chipId = 0;
    std::string projectName;
    std::string version;

    /// Nothing unless `start` holds at least `kHeaderBytes` of an app image: a bootloader, a merged
    /// full-flash.bin or any other file has no app descriptor there.
    static std::optional<AppImage> read(std::span<const uint8_t> start);
};

}  // namespace ota
