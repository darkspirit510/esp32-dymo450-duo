#pragma once

#include <string>
#include <vector>

#include "http/Installer.h"

/// Records which release tags were to be installed; the download itself never runs. With `refuses`, the task can't
/// be started.
class RecordingInstaller : public http::Installer {
public:
    bool start(const std::string& tag) override {
        if (refuses) {
            return false;
        }
        tags.push_back(tag);
        return true;
    }

    std::vector<std::string> tags;
    bool refuses = false;
};
