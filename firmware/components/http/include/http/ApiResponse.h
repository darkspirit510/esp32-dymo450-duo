#pragma once

#include <string>

namespace http {

/// One designer API reply: an HTTP status and a JSON body.
struct ApiResponse {
    int status = 200;
    std::string body;
};

}  // namespace http
