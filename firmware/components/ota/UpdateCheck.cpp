#include "ota/UpdateCheck.h"

#include "ota/ReleaseJson.h"
#include "ota/VersionCount.h"

namespace ota {

namespace {

constexpr int kOk = 200;
constexpr int kNotFound = 404;

}  // namespace

UpdateCheck::UpdateCheck(
    ReleaseSource& source,
    const printer::Clock& clock,
    std::string runningVersion
)
    : source_(source), clock_(clock), runningVersion_(std::move(runningVersion)) {}

std::expected<UpdateInfo, OtaError> UpdateCheck::checkNow() {
    const std::lock_guard<std::mutex> request(requestMutex_);
    return check();
}

void UpdateCheck::tick() {
    const std::lock_guard<std::mutex> request(requestMutex_);
    {
        const std::lock_guard<std::mutex> cache(cacheMutex_);
        const int64_t wait = lastAttemptFailed_ ? kRetryMs : kIntervalMs;
        if (lastAttemptMs_ && clock_.nowMs() - *lastAttemptMs_ < wait) {
            return;
        }
    }
    (void)check();
}

UpdateInfo UpdateCheck::info() const {
    const std::lock_guard<std::mutex> cache(cacheMutex_);
    UpdateInfo info;
    info.available = available_;
    if (latestTag_) {
        info.latest = std::to_string(*VersionCount::ofTag(*latestTag_));
    }
    if (lastAnswerMs_) {
        info.checkedAgoS = (clock_.nowMs() - *lastAnswerMs_) / 1000;
    }
    return info;
}

std::optional<std::string> UpdateCheck::latestTag() const {
    const std::lock_guard<std::mutex> cache(cacheMutex_);
    return latestTag_;
}

std::expected<UpdateInfo, OtaError> UpdateCheck::check() {
    // Taken before the request, so a slow or failed request still counts as the day's attempt.
    {
        const std::lock_guard<std::mutex> cache(cacheMutex_);
        lastAttemptMs_ = clock_.nowMs();
        lastAttemptFailed_ = true;
    }
    const auto reply = source_.latest();
    if (!reply || (reply->status != kOk && reply->status != kNotFound)) {
        return std::unexpected(OtaError::NoInternet);
    }
    std::optional<std::string> tag;
    if (reply->status == kOk) {
        tag = ReleaseJson::tagName(reply->body);
        if (!tag) {
            // A 200 that isn't a release reply: a captive portal or a proxy, not GitHub.
            return std::unexpected(OtaError::NoInternet);
        }
        if (!VersionCount::ofTag(*tag)) {
            // Not a release of this project's scheme: nothing to install.
            tag.reset();
        }
    }
    const auto running = VersionCount::of(runningVersion_);
    {
        const std::lock_guard<std::mutex> cache(cacheMutex_);
        latestTag_ = tag;
        available_ = tag && running && *VersionCount::ofTag(*tag) > *running;
        lastAnswerMs_ = clock_.nowMs();
        lastAttemptFailed_ = false;
    }
    return info();
}

}  // namespace ota
