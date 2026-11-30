#include "HttpsImageStream.h"

#include <cstring>

#include "esp_crt_bundle.h"
#include "esp_http_client.h"
#include "esp_log.h"
#include "esp_ota_ops.h"
#include "sdkconfig.h"

namespace {

constexpr const char* kTag = "ota";
/// GitHub's redirect to the asset host carries a URL of about 1 KB and about 6 KB of headers; 512 B is too small.
constexpr int kBufferBytes = 4096;
constexpr int kTimeoutMs = 15000;

}  // namespace

HttpsImageStream::HttpsImageStream(
    std::string url
)
    : url_(std::move(url)) {}

HttpsImageStream::~HttpsImageStream() {
    abort();
}

std::expected<ota::AppImage, ota::OtaError> HttpsImageStream::open() {
    esp_http_client_config_t http{};
    http.url = url_.c_str();
    http.crt_bundle_attach = esp_crt_bundle_attach;
    http.buffer_size = kBufferBytes;
    http.buffer_size_tx = kBufferBytes;
    http.timeout_ms = kTimeoutMs;
    http.keep_alive_enable = true;
    esp_https_ota_config_t config{};
    config.http_config = &http;

    esp_err_t err = esp_https_ota_begin(&config, &handle_);
    if (err != ESP_OK) {
        ESP_LOGW(kTag, "esp_https_ota_begin failed: %s", esp_err_to_name(err));
        handle_ = nullptr;
        return std::unexpected(ota::OtaError::NoInternet);
    }
    esp_app_desc_t description{};
    err = esp_https_ota_get_img_desc(handle_, &description);
    if (err != ESP_OK) {
        ESP_LOGW(kTag, "reading the app descriptor failed: %s", esp_err_to_name(err));
        return std::unexpected(ota::OtaError::DownloadFailed);
    }
    ota::AppImage image;
    // esp_https_ota checks the image header's chip itself before it writes.
    image.chipId = CONFIG_IDF_FIRMWARE_CHIP_ID;
    image.projectName.assign(description.project_name, strnlen(description.project_name, sizeof(description.project_name)));
    image.version.assign(description.version, strnlen(description.version, sizeof(description.version)));
    return image;
}

std::expected<bool, ota::OtaError> HttpsImageStream::next() {
    const esp_err_t err = esp_https_ota_perform(handle_);
    if (err == ESP_ERR_HTTPS_OTA_IN_PROGRESS) {
        return false;
    }
    if (err != ESP_OK || !esp_https_ota_is_complete_data_received(handle_)) {
        ESP_LOGW(kTag, "download failed: %s", esp_err_to_name(err));
        return std::unexpected(ota::OtaError::DownloadFailed);
    }
    return true;
}

size_t HttpsImageStream::done() const {
    const int read = handle_ == nullptr ? 0 : esp_https_ota_get_image_len_read(handle_);
    return read < 0 ? 0 : static_cast<size_t>(read);
}

size_t HttpsImageStream::total() const {
    const int size = handle_ == nullptr ? 0 : esp_https_ota_get_image_size(handle_);
    return size < 0 ? 0 : static_cast<size_t>(size);
}

std::expected<std::string, ota::OtaError> HttpsImageStream::finish() {
    // esp_ota_end() (checksum and SHA-256) and esp_ota_set_boot_partition(); frees the handle either way.
    const esp_err_t err = esp_https_ota_finish(handle_);
    handle_ = nullptr;
    if (err == ESP_ERR_OTA_VALIDATE_FAILED) {
        return std::unexpected(ota::OtaError::VerifyFailed);
    }
    if (err != ESP_OK) {
        ESP_LOGW(kTag, "esp_https_ota_finish failed: %s", esp_err_to_name(err));
        return std::unexpected(ota::OtaError::DownloadFailed);
    }
    return std::string(esp_ota_get_boot_partition()->label);
}

void HttpsImageStream::abort() {
    if (handle_ != nullptr) {
        esp_https_ota_abort(handle_);
        handle_ = nullptr;
    }
}
