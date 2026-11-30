#pragma once

#include <string>

namespace http {

/// Starts the GitHub pull of a release's `firmware.bin` on its own task: esp_https_ota on the device. The update is
/// reserved before; the task runs it through the Updater.
class Installer {
public:
    virtual ~Installer() = default;

    virtual void start(const std::string& tag) = 0;
};

}  // namespace http
