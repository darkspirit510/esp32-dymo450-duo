#include "http/UploadImageStream.h"

#include <algorithm>

#include "http/RequestBody.h"

namespace http {

UploadImageStream::UploadImageStream(
    BodyReader& body,
    ota::FlashTarget& flash,
    size_t contentLength
)
    : body_(body), flash_(flash), total_(contentLength) {}

std::expected<ota::AppImage, ota::OtaError> UploadImageStream::open() {
    if (total_ > flash_.capacity()) {
        return std::unexpected(ota::OtaError::TooLarge);
    }
    if (total_ < ota::AppImage::kHeaderBytes) {
        return std::unexpected(ota::OtaError::WrongImage);
    }
    start_.resize(ota::AppImage::kHeaderBytes);
    if (!RequestBody::readAll(body_, start_)) {
        return std::unexpected(ota::OtaError::BadRequest);
    }
    const auto image = ota::AppImage::read(start_);
    if (!image) {
        return std::unexpected(ota::OtaError::WrongImage);
    }
    return *image;
}

std::expected<bool, ota::OtaError> UploadImageStream::next() {
    if (!begun_) {
        if (!flash_.begin(total_)) {
            return std::unexpected(ota::OtaError::DownloadFailed);
        }
        begun_ = true;
        if (!flash_.write(start_)) {
            return std::unexpected(ota::OtaError::DownloadFailed);
        }
        done_ = start_.size();
        return done_ == total_;
    }
    chunk_.resize(std::min(kChunkBytes, total_ - done_));
    const size_t count = body_.read(chunk_);
    if (count == 0) {
        // The upload broke off; the browser that sent it is gone, so the code hardly matters.
        return std::unexpected(ota::OtaError::BadRequest);
    }
    if (!flash_.write(std::span<const uint8_t>(chunk_.data(), count))) {
        return std::unexpected(ota::OtaError::DownloadFailed);
    }
    done_ += count;
    return done_ == total_;
}

size_t UploadImageStream::done() const {
    return done_;
}

size_t UploadImageStream::total() const {
    return total_;
}

std::expected<std::string, ota::OtaError> UploadImageStream::finish() {
    return flash_.finish();
}

void UploadImageStream::abort() {
    if (begun_) {
        flash_.abort();
    }
}

}  // namespace http
