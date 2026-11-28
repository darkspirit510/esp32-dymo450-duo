#pragma once

#include <string>
#include <string_view>

#include "network/ScanList.h"

namespace network {

/// The Setup portal's HTML: plain pages with inline CSS and a few lines of script, since a phone's captive
/// sheet is a limited browser. Every value from outside (SSIDs above all) is escaped.
class PortalPages {
public:
    /// What the form shows besides the scan list: an error from the last try, and the fields to keep.
    struct FormState {
        std::string_view error;
        std::string_view ssid;
        std::string_view hostname;
        std::string_view currentHostname;
    };

    static std::string form(const ScanList& networks, const FormState& state);
    static std::string connecting(std::string_view ssid);
    static std::string connected(std::string_view ssid, std::string_view hostname, std::string_view ip);
    static std::string failed(std::string_view ssid);

    static std::string escape(std::string_view text);
};

}  // namespace network
