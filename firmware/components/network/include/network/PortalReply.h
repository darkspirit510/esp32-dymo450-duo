#pragma once

#include <string>

namespace network {

/// One Setup portal reply: an HTML page, or a redirect to `location`.
struct PortalReply {
    int status = 200;
    std::string location;
    std::string body;
};

}  // namespace network
