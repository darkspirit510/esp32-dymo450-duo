#pragma once

#include "esp_ota_ops.h"
#include "ota/FlashTarget.h"

/// The passive app slot through esp_ota_*: what an upload writes into.
class EspFlashTarget : public ota::FlashTarget {
public:
    size_t capacity() const override;
    bool begin(size_t imageSize) override;
    bool write(std::span<const uint8_t> bytes) override;
    std::expected<std::string, ota::OtaError> finish() override;
    void abort() override;

private:
    const esp_partition_t* partition_ = nullptr;
    esp_ota_handle_t handle_ = 0;
    bool open_ = false;
};
