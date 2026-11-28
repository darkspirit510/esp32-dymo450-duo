#pragma once

#include <string>

namespace settings {

/// Told when the hostname changes, so mDNS re-announces it without a reboot.
class HostnameListener {
public:
    virtual ~HostnameListener() = default;

    virtual void onHostnameChanged(const std::string& hostname) = 0;
};

}  // namespace settings
