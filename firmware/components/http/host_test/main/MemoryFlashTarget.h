#pragma once

#include <cstddef>
#include <cstdint>
#include <span>
#include <string>
#include <vector>

#include "ota/FlashTarget.h"

/// The passive app slot in memory: records what was written and whether it was verified and set to boot.
class MemoryFlashTarget : public ota::FlashTarget {
public:
    size_t capacity() const override {
        return 0x400000;
    }

    bool begin(size_t imageSize) override {
        begun = true;
        expected = imageSize;
        written.clear();
        return true;
    }

    bool write(std::span<const uint8_t> bytes) override {
        written.insert(written.end(), bytes.begin(), bytes.end());
        return true;
    }

    std::expected<std::string, ota::OtaError> finish() override {
        if (verifyFails || written.size() != expected) {
            return std::unexpected(ota::OtaError::VerifyFailed);
        }
        booted = true;
        return std::string("ota_1");
    }

    void abort() override {
        aborted = true;
    }

    bool begun = false;
    bool booted = false;
    bool aborted = false;
    bool verifyFails = false;
    size_t expected = 0;
    std::vector<uint8_t> written;
};
