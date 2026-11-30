#pragma once

#include <optional>
#include <string_view>

#include "device_clock/TimeSource.h"
#include "diagnostics/LogLevel.h"
#include "diagnostics/ResetReason.h"
#include "http/ApiError.h"
#include "ota/OtaError.h"
#include "ota/OtaState.h"
#include "ota/UpdateResult.h"
#include "printer/JobError.h"
#include "printer/JobState.h"
#include "printer/Printer.h"
#include "printer/PrinterState.h"

namespace http {

/// Every enumerated value the API sends, in lowercase kebab-case (spec §12, Naming), and each error's HTTP status.
class ApiNames {
public:
    /// `tape` or `label`; empty for anything else.
    static std::optional<printer::Printer> printerFrom(std::optional<std::string_view> name);
    static std::string_view of(printer::Printer printer);
    static std::string_view of(printer::PrinterState state);
    static std::string_view of(printer::JobState state);
    /// Empty for `JobError::None`, which is sent as `null`.
    static std::string_view of(printer::JobError error);
    static std::string_view of(ApiError error);
    static std::string_view of(device_clock::TimeSource source);
    static std::string_view of(diagnostics::ResetReason reason);
    static std::string_view of(diagnostics::LogLevel level);
    static std::string_view of(ota::OtaState state);
    static std::string_view of(ota::UpdateResult result);
    /// The API error each update failure is sent as.
    static ApiError errorOf(ota::OtaError error);
    static int httpStatus(ApiError error);
};

}  // namespace http
