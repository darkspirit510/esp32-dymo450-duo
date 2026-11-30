#include "EspFlashTarget.h"

#include "esp_log.h"

namespace {

constexpr const char* kTag = "ota";

}  // namespace

size_t EspFlashTarget::capacity() const {
    const esp_partition_t* next = esp_ota_get_next_update_partition(nullptr);
    return next == nullptr ? 0 : next->size;
}

bool EspFlashTarget::begin(size_t imageSize) {
    partition_ = esp_ota_get_next_update_partition(nullptr);
    if (partition_ == nullptr) {
        ESP_LOGE(kTag, "no passive app slot");
        return false;
    }
    const esp_err_t err = esp_ota_begin(partition_, imageSize, &handle_);
    if (err != ESP_OK) {
        ESP_LOGE(kTag, "esp_ota_begin failed: %s", esp_err_to_name(err));
        return false;
    }
    open_ = true;
    return true;
}

bool EspFlashTarget::write(std::span<const uint8_t> bytes) {
    const esp_err_t err = esp_ota_write(handle_, bytes.data(), bytes.size());
    if (err != ESP_OK) {
        ESP_LOGE(kTag, "esp_ota_write failed: %s", esp_err_to_name(err));
        return false;
    }
    return true;
}

std::expected<std::string, ota::OtaError> EspFlashTarget::finish() {
    open_ = false;
    // Checks the image's checksum and SHA-256, and frees the handle either way.
    esp_err_t err = esp_ota_end(handle_);
    if (err != ESP_OK) {
        ESP_LOGE(kTag, "esp_ota_end failed: %s", esp_err_to_name(err));
        return std::unexpected(ota::OtaError::VerifyFailed);
    }
    err = esp_ota_set_boot_partition(partition_);
    if (err != ESP_OK) {
        ESP_LOGE(kTag, "esp_ota_set_boot_partition failed: %s", esp_err_to_name(err));
        return std::unexpected(ota::OtaError::VerifyFailed);
    }
    return std::string(partition_->label);
}

void EspFlashTarget::abort() {
    if (open_) {
        esp_ota_abort(handle_);
        open_ = false;
    }
}
