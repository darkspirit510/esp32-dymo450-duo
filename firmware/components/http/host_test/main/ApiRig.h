#pragma once

#include <cstdint>
#include <optional>
#include <string>
#include <vector>

#include "FakePrinter.h"
#include "FixedNetworkInfo.h"
#include "FixedNtpInfo.h"
#include "ImageBytes.h"
#include "MemoryFlashTarget.h"
#include "MemoryUpdateRecordStore.h"
#include "RecordingInstaller.h"
#include "RecordingRestart.h"
#include "ScriptedReleaseSource.h"
#include "ManualClock.h"
#include "MemoryCalibrationStore.h"
#include "MemoryHostnameStore.h"
#include "MemoryLastMediaStore.h"
#include "MemoryNtpServerStore.h"
#include "RecordingHostnameListener.h"
#include "RecordingNtpServerListener.h"
#include "RecordingWifiReset.h"
#include "device_clock/DeviceClock.h"
#include "diagnostics/DeviceLog.h"
#include "diagnostics/JobHistory.h"
#include "diagnostics/ResetReason.h"
#include "http/CalibrationApi.h"
#include "http/CoreUpdateGate.h"
#include "http/DesignerApi.h"
#include "http/DiagnosticsApi.h"
#include "http/OtaApi.h"
#include "ota/LastUpdate.h"
#include "ota/UpdateCheck.h"
#include "ota/UpdateRecord.h"
#include "ota/Updater.h"
#include "printer/PrinterCore.h"
#include "settings/CalibrationTable.h"
#include "settings/HostnameSetting.h"
#include "settings/LastMediaRecorder.h"
#include "settings/NtpServerSetting.h"

/// The designer, calibration, diagnostics and OTA APIs over the real printer core on a plugged-in fake 450 Duo, driven
/// by a manual clock. The Device log is not installed as the ESP_LOG output unless a test does so. The running app is
/// in `ota_0`, and the bootloader last dropped `ota_1`; `lastBoot` is the UpdateRecord an earlier boot left in NVS, and
/// `pendingVerify` boots a new app whose self-test hasn't passed yet.
class ApiRig {
public:
    static constexpr uint8_t kTapeOut = 0x05;
    static constexpr uint8_t kLabelOut = 0x02;
    static constexpr size_t kLogBytes = 8192;

    explicit ApiRig(
        std::optional<ota::UpdateRecord> lastBoot = std::nullopt,
        bool pendingVerify = false
    )
        : fake(FakePrinter::duo450Descriptor()),
          core(fake, clock, "b7f2"),
          gate(core),
          updater(gate, records, restart, ota::ImageRules{"dymo450duo", ImageBytes::kEsp32s3}),
          updateCheck(github, clock, "142-gabc1234"),
          lastUpdate(seeded(records, lastBoot), "ota_0", pendingVerify, std::string("ota_1")),
          otaApi(updater, updateCheck, lastUpdate, flash, installer),
          recorder(store),
          hostname(hostnameStore),
          ntp(ntpStore),
          deviceClock(clock),
          logStorage(kLogBytes),
          log(logStorage, clock),
          history(clock),
          api(core, recorder, hostname, ntp, ntpInfo, deviceClock, network, wifiReset, otaApi, "142-gabc1234"),
          diagnosticsApi(core, history, log, diagnostics::ResetReason::PowerOn, "b7f2"),
          calibration(calibrationStore),
          calibrationApi(core, calibration) {
        core.runner().setCalibration(&calibration);
        core.runner().addObserver(&recorder);
        core.runner().addObserver(&history);
        hostname.setListener(&announcer);
        ntp.setListener(&sntp);
        fake.plugIn();
        fake.deliver();
    }

    /// The record store as an earlier boot left it.
    static MemoryUpdateRecordStore& seeded(MemoryUpdateRecordStore& store, std::optional<ota::UpdateRecord> record) {
        store.stored = std::move(record);
        return store;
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
    MemoryFlashTarget flash;
    ScriptedReleaseSource github;
    MemoryUpdateRecordStore records;
    RecordingRestart restart;
    RecordingInstaller installer;
    http::CoreUpdateGate gate;
    ota::Updater updater;
    ota::UpdateCheck updateCheck;
    ota::LastUpdate lastUpdate;
    http::OtaApi otaApi;
    MemoryLastMediaStore store;
    settings::LastMediaRecorder recorder;
    MemoryHostnameStore hostnameStore;
    RecordingHostnameListener announcer;
    settings::HostnameSetting hostname;
    MemoryNtpServerStore ntpStore;
    RecordingNtpServerListener sntp;
    settings::NtpServerSetting ntp;
    FixedNtpInfo ntpInfo;
    device_clock::DeviceClock deviceClock;
    std::vector<uint8_t> logStorage;
    diagnostics::DeviceLog log;
    diagnostics::JobHistory history;
    FixedNetworkInfo network;
    RecordingWifiReset wifiReset;
    http::DesignerApi api;
    http::DiagnosticsApi diagnosticsApi;
    MemoryCalibrationStore calibrationStore;
    settings::CalibrationTable calibration;
    http::CalibrationApi calibrationApi;
};
