#pragma once

#include <cstddef>
#include <cstdint>
#include <span>

#include "esp_http_server.h"
#include "http/BodyReader.h"

namespace http {

/// A request body read with `httpd_req_recv`, retrying socket timeouts a few times.
class HttpdBodyReader : public BodyReader {
public:
    explicit HttpdBodyReader(
        httpd_req_t* request
    );

    size_t read(std::span<uint8_t> into) override;

private:
    static constexpr int kTimeoutRetries = 5;

    httpd_req_t* request_;
};

}  // namespace http
