#pragma once

#include <cstdint>

#include "ota/SelfTestChecks.h"
#include "ota/SelfTestVerdict.h"
#include "printer/Clock.h"

namespace ota {

/// The first boot of a new app: it passes once the HTTP server runs, the USB host stack is installed and the
/// station has an IP, all within 60 s of the test starting; otherwise it fails and the app rolls back.
class SelfTest {
public:
    static constexpr int64_t kWindowMs = 60 * 1000;

    explicit SelfTest(
        const printer::Clock& clock
    );

    SelfTestVerdict check(const SelfTestChecks& checks) const;

private:
    const printer::Clock& clock_;
    int64_t startMs_;
};

}  // namespace ota
