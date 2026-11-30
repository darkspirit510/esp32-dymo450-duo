#pragma once

#include <string>

namespace ota {

/// GitHub's answer to the latest-release request: the HTTP status and the body.
struct ReleaseReply {
    int status = 0;
    std::string body;
};

}  // namespace ota
