#pragma once

#include <cstdint>
#include <optional>
#include <string>

#include "device_clock/TimeSource.h"
#include "ota/LastUpdateReport.h"
#include "ota/OtaProgress.h"
#include "ota/UpdateInfo.h"
#include "printer/JobStatus.h"
#include "printer/Printer.h"
#include "printer/PrinterState.h"

namespace http {

/// What one `GET /api/status` reports, read from the printer core in one go.
struct StatusView {
    bool connected = false;
    printer::Printer checked = printer::Printer::Tape;
    printer::PrinterState label = printer::PrinterState::NotChecked;
    printer::PrinterState tape = printer::PrinterState::NotChecked;
    /// A job is waiting or sending, or an update is running.
    bool busy = false;
    std::optional<printer::JobStatus> job;
    std::string version;
    int64_t uptimeMs = 0;
    /// Wall-clock UTC in epoch ms; nothing with no time source.
    std::optional<int64_t> time;
    device_clock::TimeSource timeSource = device_clock::TimeSource::None;
    /// The cached update check.
    ota::UpdateInfo update;
    /// The running update, or the last one's error.
    ota::OtaProgress ota;
    /// How the last update ended, until acknowledged.
    std::optional<ota::LastUpdateReport> lastUpdate;
};

}  // namespace http
