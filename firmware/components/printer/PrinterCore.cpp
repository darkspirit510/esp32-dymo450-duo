#include "printer/PrinterCore.h"

namespace printer {

PrinterCore::PrinterCore(
    UsbTransport& transport,
    const Clock& clock,
    std::string bootId
)
    : clock_(clock),
      session_(transport),
      poller_(session_, clock),
      ids_(std::move(bootId)),
      runner_(session_, poller_, clock, ids_) {}

std::mutex& PrinterCore::mutex() {
    return mutex_;
}

PrinterSession& PrinterCore::session() {
    return session_;
}

StatusPoller& PrinterCore::poller() {
    return poller_;
}

JobRunner& PrinterCore::runner() {
    return runner_;
}

const Clock& PrinterCore::clock() const {
    return clock_;
}

void PrinterCore::tick() {
    poller_.tick();
    runner_.tick();
}

bool PrinterCore::busy() const {
    return updating_ || runner_.busy();
}

bool PrinterCore::holdForUpdate() {
    if (busy()) {
        return false;
    }
    updating_ = true;
    return true;
}

void PrinterCore::releaseUpdate() {
    updating_ = false;
}

}  // namespace printer
