#pragma once

#include <optional>
#include <string>

#include "ota/ReleaseSource.h"

/// Answers the latest-release request with whatever the test set, and counts the requests.
class ScriptedReleaseSource : public ota::ReleaseSource {
public:
    std::optional<ota::ReleaseReply> latest() override {
        requests++;
        return reply;
    }

    void release(const std::string& tag) {
        reply = ota::ReleaseReply{200, R"({ "tag_name": ")" + tag + R"(", "assets": [] })"};
    }

    void none() {
        reply = ota::ReleaseReply{404, R"({ "message": "Not Found" })"};
    }

    void unreachable() {
        reply = std::nullopt;
    }

    std::optional<ota::ReleaseReply> reply;
    int requests = 0;
};
