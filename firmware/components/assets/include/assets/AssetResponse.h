#pragma once

#include <cstdint>
#include <span>
#include <string_view>

namespace assets {

/// What to send for a GET of an embedded asset. Empty header fields are not sent.
struct AssetResponse {
    int status;
    std::string_view contentType;
    std::string_view contentEncoding;
    std::string_view cacheControl;
    std::string_view etag;
    std::span<const uint8_t> body;
};

}  // namespace assets
