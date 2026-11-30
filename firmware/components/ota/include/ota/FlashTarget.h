#pragma once

#include <cstddef>
#include <cstdint>
#include <expected>
#include <span>
#include <string>

#include "ota/OtaError.h"

namespace ota {

/// The passive app slot, written with esp_ota_* on the device.
class FlashTarget {
public:
    virtual ~FlashTarget() = default;

    /// The slot's size in bytes.
    virtual size_t capacity() const = 0;
    /// esp_ota_begin(): erases what the image needs. False if the slot can't be opened.
    virtual bool begin(size_t imageSize) = 0;
    virtual bool write(std::span<const uint8_t> bytes) = 0;
    /// esp_ota_end() (checksum and SHA-256) and esp_ota_set_boot_partition(): the slot's label, or `VerifyFailed`.
    virtual std::expected<std::string, OtaError> finish() = 0;
    /// esp_ota_abort().
    virtual void abort() = 0;
};

}  // namespace ota
