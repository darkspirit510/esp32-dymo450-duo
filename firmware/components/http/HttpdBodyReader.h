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

    /// Body bytes taken so far.
    size_t bytesRead() const;

private:
    /// httpd serves one request at a time, so a stalled upload holds every other page up: one retry of the
    /// 5 s socket timeout, then give up.
    static constexpr int kTimeoutRetries = 1;

    httpd_req_t* request_;
    size_t bytesRead_ = 0;
};

}  // namespace http
