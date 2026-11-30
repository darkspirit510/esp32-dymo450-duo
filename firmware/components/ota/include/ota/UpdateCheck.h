#pragma once

#include <cstdint>
#include <expected>
#include <mutex>
#include <optional>
#include <string>

#include "ota/OtaError.h"
#include "ota/ReleaseSource.h"
#include "ota/UpdateInfo.h"
#include "printer/Clock.h"

namespace ota {

/// The update check against GitHub's latest release: once after boot, every 24 h and on Check now. It caches the
/// result; it never installs anything.
///
/// The daily check (`tick()`, from its own task) and Check now (from the HTTP server) may run at the same time;
/// requests are made one at a time, and `info()` never waits for one.
class UpdateCheck {
public:
    static constexpr int64_t kIntervalMs = 24LL * 60 * 60 * 1000;
    /// After a failed daily check: a DNS hiccup or GitHub's rate limit shouldn't hide an update for a day.
    static constexpr int64_t kRetryMs = 60LL * 60 * 1000;

    UpdateCheck(
        ReleaseSource& source,
        const printer::Clock& clock,
        std::string runningVersion
    );

    /// Check now: the fresh result, or `NoInternet` when GitHub could not be reached or answered with an error.
    /// A 404 (no published release) is a result, not an error. A failure keeps the last result.
    std::expected<UpdateInfo, OtaError> checkNow();
    /// The daily check: the first call checks, then once 24 h passed since the last attempt. Failures stay silent.
    void tick();
    UpdateInfo info() const;
    /// The latest release's tag (`v150`), for Install; nothing with no published release.
    std::optional<std::string> latestTag() const;

private:
    std::expected<UpdateInfo, OtaError> check();

    ReleaseSource& source_;
    const printer::Clock& clock_;
    std::string runningVersion_;
    /// Held for a whole request, so two checks never overlap.
    std::mutex requestMutex_;
    /// Held only to read or write the fields below.
    mutable std::mutex cacheMutex_;
    std::optional<int64_t> lastAttemptMs_;
    std::optional<int64_t> lastAnswerMs_;
    /// The last attempt got no usable answer, so the next comes after kRetryMs.
    bool lastAttemptFailed_ = false;
    std::optional<std::string> latestTag_;
    bool available_ = false;
};

}  // namespace ota
