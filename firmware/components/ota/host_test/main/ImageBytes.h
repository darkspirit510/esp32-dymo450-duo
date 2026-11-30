#pragma once

#include <cstddef>
#include <cstdint>
#include <string>
#include <vector>

/// The start of a firmware image as esptool lays it out: the 24-byte image header, the first segment's 8-byte
/// header, then the 256-byte app descriptor. Only the fields the update reads are filled in.
class ImageBytes {
public:
    static constexpr uint16_t kEsp32s3 = 9;

    static std::vector<uint8_t> app(const std::string& project, const std::string& version, uint16_t chipId = kEsp32s3) {
        std::vector<uint8_t> bytes(32 + 256, 0);
        bytes[0] = 0xE9;
        bytes[1] = 4;
        bytes[12] = static_cast<uint8_t>(chipId & 0xFF);
        bytes[13] = static_cast<uint8_t>(chipId >> 8);
        // esp_app_desc_t.magic_word 0xABCD5432, little-endian.
        bytes[32] = 0x32;
        bytes[33] = 0x54;
        bytes[34] = 0xCD;
        bytes[35] = 0xAB;
        put(bytes, 32 + 16, version);
        put(bytes, 32 + 48, project);
        return bytes;
    }

    /// The start of full-flash.bin: the bootloader's image header, followed by its own descriptor, not an app's.
    static std::vector<uint8_t> bootloader() {
        std::vector<uint8_t> bytes(32 + 256, 0);
        bytes[0] = 0xE9;
        bytes[12] = static_cast<uint8_t>(kEsp32s3);
        // esp_bootloader_desc_t starts with the magic byte 0x50.
        bytes[32] = 0x50;
        return bytes;
    }

    /// `size` bytes of a whole image: the app start, then a counting pattern.
    static std::vector<uint8_t> wholeApp(const std::string& project, const std::string& version, size_t size) {
        auto bytes = app(project, version);
        for (size_t i = bytes.size(); i < size; i++) {
            bytes.push_back(static_cast<uint8_t>(i * 7));
        }
        bytes.resize(size);
        return bytes;
    }

private:
    static void put(std::vector<uint8_t>& bytes, size_t at, const std::string& text) {
        for (size_t i = 0; i < text.size() && i < 32; i++) {
            bytes[at + i] = static_cast<uint8_t>(text[i]);
        }
    }
};
