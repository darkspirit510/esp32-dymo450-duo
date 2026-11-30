#pragma once

#include "ota/ReleaseSource.h"

/// `GET https://api.github.com/repos/<CONFIG_DYMO_UPDATE_REPO>/releases/latest` with esp_http_client and the
/// certificate bundle, unauthenticated.
class GithubReleaseSource : public ota::ReleaseSource {
public:
    std::optional<ota::ReleaseReply> latest() override;
};
