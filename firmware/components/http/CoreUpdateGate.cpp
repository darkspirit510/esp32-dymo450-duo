#include "http/CoreUpdateGate.h"

#include <mutex>

namespace http {

CoreUpdateGate::CoreUpdateGate(
    printer::PrinterCore& core
)
    : core_(core) {}

bool CoreUpdateGate::tryHold() {
    const std::lock_guard<std::mutex> lock(core_.mutex());
    return core_.holdForUpdate();
}

void CoreUpdateGate::release() {
    const std::lock_guard<std::mutex> lock(core_.mutex());
    core_.releaseUpdate();
}

}  // namespace http
