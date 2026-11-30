#pragma once

#include <mutex>
#include <string>

#include "printer/Clock.h"
#include "printer/JobIdGenerator.h"
#include "printer/JobRunner.h"
#include "printer/PrinterSession.h"
#include "printer/StatusPoller.h"
#include "printer/UsbTransport.h"

namespace printer {

/// The printer session, status poller and job runner over one transport, and the mutex that guards them.
///
/// Two tasks touch the core: the printer task (USB events and tick) and the HTTP server. Each holds
/// `mutex()` for every call into the core, USB event delivery included.
class PrinterCore {
public:
    PrinterCore(
        UsbTransport& transport,
        const Clock& clock,
        std::string bootId
    );

    std::mutex& mutex();
    PrinterSession& session();
    StatusPoller& poller();
    JobRunner& runner();
    const Clock& clock() const;

    /// One step of the printer task: poll the status, then move the job on.
    void tick();

    /// A job waits or runs, or an update holds the core: Print and the locked settings answer `busy`.
    bool busy() const;
    /// Holds the core for an update; false while busy. A held core refuses every new job.
    bool holdForUpdate();
    void releaseUpdate();

private:
    std::mutex mutex_;
    const Clock& clock_;
    PrinterSession session_;
    StatusPoller poller_;
    JobIdGenerator ids_;
    JobRunner runner_;
    bool updating_ = false;
};

}  // namespace printer
