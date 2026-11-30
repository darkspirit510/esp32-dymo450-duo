#pragma once

#include <cstddef>
#include <functional>
#include <optional>
#include <string>
#include <vector>

#include "ImageBytes.h"
#include "ota/ImageStream.h"

/// An image in `parts` writes, with scriptable failures, recording what reached the slot.
class ScriptedImageStream : public ota::ImageStream {
public:
    ScriptedImageStream(
        std::vector<uint8_t> start,
        size_t total,
        int parts
    )
        : start_(std::move(start)), total_(total), parts_(parts) {}

    std::expected<ota::AppImage, ota::OtaError> open() override {
        opened = true;
        if (openError) {
            return std::unexpected(*openError);
        }
        const auto image = ota::AppImage::read(start_);
        if (!image) {
            return std::unexpected(ota::OtaError::WrongImage);
        }
        return *image;
    }

    std::expected<bool, ota::OtaError> next() override {
        if (writeErrorAtPart && *writeErrorAtPart == written) {
            return std::unexpected(ota::OtaError::DownloadFailed);
        }
        written++;
        if (onWrite) {
            onWrite();
        }
        return written == parts_;
    }

    size_t done() const override {
        return total_ * written / parts_;
    }

    size_t total() const override {
        return total_;
    }

    std::expected<std::string, ota::OtaError> finish() override {
        if (onFinish) {
            onFinish();
        }
        if (finishError) {
            return std::unexpected(*finishError);
        }
        finished = true;
        return std::string("ota_1");
    }

    void abort() override {
        aborted = true;
    }

    std::optional<ota::OtaError> openError;
    std::optional<int> writeErrorAtPart;
    std::optional<ota::OtaError> finishError;
    std::function<void()> onWrite;
    std::function<void()> onFinish;
    bool opened = false;
    int written = 0;
    bool finished = false;
    bool aborted = false;

private:
    std::vector<uint8_t> start_;
    size_t total_;
    int parts_;
};
