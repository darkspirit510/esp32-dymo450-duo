#pragma once

#include <string>
#include <vector>

#include "http/Installer.h"

/// Records which release tags were to be installed; the download itself never runs.
class RecordingInstaller : public http::Installer {
public:
    void start(const std::string& tag) override {
        tags.push_back(tag);
    }

    std::vector<std::string> tags;
};
