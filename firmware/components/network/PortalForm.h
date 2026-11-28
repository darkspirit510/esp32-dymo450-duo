#pragma once

#include <string>
#include <string_view>

namespace network {

/// The Setup portal's `application/x-www-form-urlencoded` fields, decoded. Missing fields are empty.
struct PortalForm {
    std::string ssid;
    std::string password;
    std::string hostname;

    static PortalForm parse(std::string_view body);
};

}  // namespace network
