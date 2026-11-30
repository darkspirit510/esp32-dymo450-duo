#pragma once

#include <cstdint>
#include <string>

#include "ota/AppImage.h"

namespace ota {

/// Which images this device takes: its own project, built for its own chip. Any Version, older ones included.
struct ImageRules {
    std::string projectName;
    uint16_t chipId = 0;

    bool accepts(const AppImage& image) const;
};

}  // namespace ota
