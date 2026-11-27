#include "HttpdBodyReader.h"

namespace http {

HttpdBodyReader::HttpdBodyReader(
    httpd_req_t* request
)
    : request_(request) {}

size_t HttpdBodyReader::read(std::span<uint8_t> into) {
    for (int attempt = 0; attempt <= kTimeoutRetries; attempt++) {
        const int received = httpd_req_recv(request_, reinterpret_cast<char*>(into.data()), into.size());
        if (received > 0) {
            return static_cast<size_t>(received);
        }
        if (received != HTTPD_SOCK_ERR_TIMEOUT) {
            return 0;
        }
    }
    return 0;
}

}  // namespace http
