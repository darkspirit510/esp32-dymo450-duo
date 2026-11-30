#include "ota/SelfTest.h"

namespace ota {

SelfTest::SelfTest(
    const printer::Clock& clock
)
    : clock_(clock), startMs_(clock.nowMs()) {}

SelfTestVerdict SelfTest::check(const SelfTestChecks& checks) const {
    if (checks.httpdRunning && checks.usbHostInstalled && checks.stationIp) {
        return SelfTestVerdict::Passed;
    }
    if (clock_.nowMs() - startMs_ >= kWindowMs) {
        return SelfTestVerdict::Failed;
    }
    return SelfTestVerdict::Pending;
}

}  // namespace ota
