#pragma once

#include <string>

namespace settings {

/// Told when the NTP server setting changes, so SNTP restarts with it without a reboot.
class NtpServerListener {
public:
    virtual ~NtpServerListener() = default;

    /// `server` is "" for automatic.
    virtual void onNtpServerChanged(const std::string& server) = 0;
};

}  // namespace settings
