#pragma once

#include <cstdint>
#include <string>
#include <vector>

namespace http {

/// A `200` file download: raw bytes, sent as `application/octet-stream` with
/// `Content-Disposition: attachment; filename="<fileName>"`.
struct ApiDownload {
    std::string fileName;
    std::vector<uint8_t> bytes;
};

}  // namespace http
