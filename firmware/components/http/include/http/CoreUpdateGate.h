#pragma once

#include "ota/UpdateGate.h"
#include "printer/PrinterCore.h"

namespace http {

/// An update's `busy`, kept by the printer core under its mutex, so Print and an update can never both start.
class CoreUpdateGate : public ota::UpdateGate {
public:
    explicit CoreUpdateGate(
        printer::PrinterCore& core
    );

    bool tryHold() override;
    void release() override;

private:
    printer::PrinterCore& core_;
};

}  // namespace http
