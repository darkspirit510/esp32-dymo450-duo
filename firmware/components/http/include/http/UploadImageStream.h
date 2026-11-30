#pragma once

#include <array>
#include <cstddef>
#include <cstdint>
#include <vector>

#include "http/BodyReader.h"
#include "ota/FlashTarget.h"
#include "ota/ImageStream.h"

namespace http {

/// `POST /api/ota/upload`: the request body as an image, written to the slot while it arrives (`esp_ota_*` fed by
/// `httpd_req_recv`). The start is held back until the Updater has checked the app descriptor.
class UploadImageStream : public ota::ImageStream {
public:
    UploadImageStream(
        BodyReader& body,
        ota::FlashTarget& flash,
        size_t contentLength
    );

    /// `TooLarge` above the slot's size (nothing read), `WrongImage` for no app image, `BadRequest` if the body
    /// broke off.
    std::expected<ota::AppImage, ota::OtaError> open() override;
    std::expected<bool, ota::OtaError> next() override;
    size_t done() const override;
    size_t total() const override;
    std::expected<std::string, ota::OtaError> finish() override;
    void abort() override;

private:
    /// One `httpd_req_recv` worth, written as it comes.
    static constexpr size_t kChunkBytes = 4096;

    BodyReader& body_;
    ota::FlashTarget& flash_;
    size_t total_;
    std::vector<uint8_t> start_;
    std::vector<uint8_t> chunk_;
    size_t done_ = 0;
    bool begun_ = false;
};

}  // namespace http
