#pragma once

#include <cstddef>
#include <string>
#include <string_view>

#include "diagnostics/DeviceLog.h"
#include "diagnostics/JobHistory.h"
#include "diagnostics/ResetReason.h"
#include "http/ApiResponse.h"
#include "http/BodyReader.h"
#include "printer/PrinterCore.h"

namespace http {

/// The diagnostics API: `GET /api/diagnostics`, `GET /api/logs?after=<seq>` and `PUT /api/diagnostics/verbose`,
/// free of esp_http_server. None of them is locked while busy. The Job history is read under the printer core's
/// mutex, the Device log under its own.
class DiagnosticsApi {
public:
    DiagnosticsApi(
        printer::PrinterCore& core,
        const diagnostics::JobHistory& history,
        diagnostics::DeviceLog& log,
        diagnostics::ResetReason resetReason,
        std::string bootId
    );

    /// `{ resetReason, uptimeMs, bootId, verbose, jobs: [ … ] }`, the last 20 jobs oldest first.
    ApiResponse diagnostics();
    /// `{ bootId, next, dropped, entries: [ … ] }`: the Device log after `after` (plain digits, 0 when missing).
    ApiResponse logs(std::string_view query);
    /// `{ "verbose": true|false }`: Debug level until turned off or the next reboot; never saved.
    ApiResponse putVerbose(size_t contentLength, BodyReader& body);

private:
    printer::PrinterCore& core_;
    const diagnostics::JobHistory& history_;
    diagnostics::DeviceLog& log_;
    diagnostics::ResetReason resetReason_;
    std::string bootId_;
};

}  // namespace http
