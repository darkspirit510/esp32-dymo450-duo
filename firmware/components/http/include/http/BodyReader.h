#pragma once

#include <cstddef>
#include <cstdint>
#include <span>

namespace http {

/// The request body as it arrives: `httpd_req_recv` on the device.
class BodyReader {
public:
    virtual ~BodyReader() = default;

    /// Reads up to `into.size()` bytes; 0 when the body ended or the connection broke.
    virtual size_t read(std::span<uint8_t> into) = 0;
};

}  // namespace http
