#pragma once

#include <string>

#include "esp_https_ota.h"
#include "ota/ImageStream.h"

/// A release's `firmware.bin` pulled from GitHub with esp_https_ota and the certificate bundle: the download is
/// redirected to a host with another CA chain, so no single root is pinned.
class HttpsImageStream : public ota::ImageStream {
public:
    explicit HttpsImageStream(
        std::string url
    );
    ~HttpsImageStream() override;

    /// Connects and reads the app descriptor; nothing is written yet. `NoInternet` if GitHub can't be reached.
    std::expected<ota::AppImage, ota::OtaError> open() override;
    std::expected<bool, ota::OtaError> next() override;
    size_t done() const override;
    size_t total() const override;
    std::expected<std::string, ota::OtaError> finish() override;
    void abort() override;

private:
    std::string url_;
    esp_https_ota_handle_t handle_ = nullptr;
};
