#pragma once

#include <cstddef>
#include <expected>
#include <string>

#include "ota/AppImage.h"
#include "ota/OtaError.h"

namespace ota {

/// One firmware image on its way into the passive app slot: an upload's body, or the GitHub download
/// (esp_https_ota). The Updater drives both the same way.
class ImageStream {
public:
    virtual ~ImageStream() = default;

    /// Reads the start of the image and nothing more; no flash is written yet.
    virtual std::expected<AppImage, OtaError> open() = 0;
    /// Writes the next part to the slot; true once the whole image is written.
    virtual std::expected<bool, OtaError> next() = 0;
    virtual size_t done() const = 0;
    /// The image size; 0 while unknown.
    virtual size_t total() const = 0;
    /// Verifies the written image (checksum and SHA-256) and makes its slot the boot partition: the partition's
    /// label. Until this succeeds the running app stays the one that boots.
    virtual std::expected<std::string, OtaError> finish() = 0;
    /// Drops a begun image; the slot is left for the next update.
    virtual void abort() = 0;
};

}  // namespace ota
