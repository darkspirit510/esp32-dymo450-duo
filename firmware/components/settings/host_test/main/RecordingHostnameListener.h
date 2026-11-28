#pragma once

#include <string>
#include <vector>

#include "settings/HostnameListener.h"

/// Records every hostname announced to it, as mDNS would announce them.
class RecordingHostnameListener : public settings::HostnameListener {
public:
    void onHostnameChanged(const std::string& hostname) override {
        announced.push_back(hostname);
    }

    std::vector<std::string> announced;
};
