#pragma once

#include <cstdint>

#include "FakePrinter.h"
#include "ManualClock.h"
#include "printer/JobIdGenerator.h"
#include "printer/JobRunner.h"
#include "printer/PrinterSession.h"
#include "printer/StatusPoller.h"

/// A plugged-in fake 450 Duo with the session, status poller and job runner on top, driven by a manual clock.
class PrinterRig {
public:
    static constexpr uint8_t kLabelOut = 0x02;
    static constexpr uint8_t kTapeOut = 0x05;

    PrinterRig()
        : fake(FakePrinter::duo450Descriptor()),
          session(fake),
          poller(session, clock),
          ids("b7f2"),
          runner(session, poller, clock, ids) {
        fake.plugIn();
        fake.deliver();
    }

    /// One pass of the printer task: deliver USB events, then tick.
    void tick() {
        fake.deliver();
        poller.tick();
        runner.tick();
        fake.deliver();
    }

    /// Moves time on in 100 ms steps, ticking each time.
    void run(int64_t ms) {
        for (int64_t elapsed = 0; elapsed < ms; elapsed += 100) {
            clock.advance(100);
            tick();
        }
    }

    FakePrinter fake;
    printer::PrinterSession session;
    ManualClock clock;
    printer::StatusPoller poller;
    printer::JobIdGenerator ids;
    printer::JobRunner runner;
};
