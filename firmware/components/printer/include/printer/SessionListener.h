#pragma once

#include "printer/Printer.h"

namespace printer {

/// Job-side events from the printer session.
class SessionListener {
public:
    virtual ~SessionListener() = default;

    /// A `send()` finished: every byte went out (`ok`) or a transfer failed.
    virtual void onSendDone(Printer printer, bool ok) = 0;
    virtual void onConnectionChanged(bool connected) = 0;
};

}  // namespace printer
