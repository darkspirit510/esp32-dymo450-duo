#pragma once

#include <cstdint>
#include <string>

#include "FakePrinter.h"
#include "FixedNetworkInfo.h"
#include "ManualClock.h"
#include "MemoryHostnameStore.h"
#include "MemoryLastMediaStore.h"
#include "RecordingHostnameListener.h"
#include "RecordingWifiReset.h"
#include "http/DesignerApi.h"
#include "printer/PrinterCore.h"
#include "settings/HostnameSetting.h"
#include "settings/LastMediaRecorder.h"

/// The designer API over the real printer core on a plugged-in fake 450 Duo, driven by a manual clock.
class ApiRig {
public:
    static constexpr uint8_t kTapeOut = 0x05;
    static constexpr uint8_t kLabelOut = 0x02;

    ApiRig()
        : fake(FakePrinter::duo450Descriptor()),
          core(fake, clock, "b7f2"),
          recorder(store),
          hostname(hostnameStore),
          api(core, recorder, hostname, network, wifiReset, "142-gabc1234") {
        core.runner().setObserver(&recorder);
        hostname.setListener(&announcer);
        fake.plugIn();
        fake.deliver();
    }

    /// Moves time on in 100 ms steps; each step is one pass of the printer task.
    void run(int64_t ms) {
        for (int64_t elapsed = 0; elapsed < ms; elapsed += 100) {
            clock.advance(100);
            const std::lock_guard<std::mutex> lock(core.mutex());
            fake.deliver();
            core.tick();
            fake.deliver();
        }
    }

    FakePrinter fake;
    ManualClock clock;
    printer::PrinterCore core;
    MemoryLastMediaStore store;
    settings::LastMediaRecorder recorder;
    MemoryHostnameStore hostnameStore;
    RecordingHostnameListener announcer;
    settings::HostnameSetting hostname;
    FixedNetworkInfo network;
    RecordingWifiReset wifiReset;
    http::DesignerApi api;
};
