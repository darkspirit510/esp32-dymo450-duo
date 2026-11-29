#pragma once

#include <string>
#include <vector>

#include "settings/NtpServerListener.h"

/// Records each NTP server change, as SNTP would be restarted with it.
class RecordingNtpServerListener : public settings::NtpServerListener {
public:
    void onNtpServerChanged(const std::string& server) override {
        changes.push_back(server);
    }

    std::vector<std::string> changes;
};
