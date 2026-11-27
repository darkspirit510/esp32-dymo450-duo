#pragma once

#include <cstdint>
#include <span>

#include "assets/Asset.h"

namespace web_assets {

/// The Version the web app was built as; equals the firmware's PROJECT_VER (scripts/build-firmware checks).
extern const char* const kWebVersion;

/// Every file of web/dist/, sorted by path.
std::span<const assets::Asset> embeddedAssets();

}  // namespace web_assets
