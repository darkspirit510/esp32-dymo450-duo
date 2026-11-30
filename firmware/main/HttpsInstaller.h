#pragma once

#include <string>

#include "http/Installer.h"
#include "ota/Updater.h"

/// Install: a task that pulls `https://github.com/<repo>/releases/download/<tag>/firmware.bin` through the Updater.
class HttpsInstaller : public http::Installer {
public:
    explicit HttpsInstaller(
        ota::Updater& updater
    );

    bool start(const std::string& tag) override;

private:
    static void run(void* arg);

    ota::Updater& updater_;
    std::string url_;
};
