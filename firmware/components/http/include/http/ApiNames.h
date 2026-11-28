#pragma once

#include <optional>
#include <string_view>

#include "http/ApiError.h"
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
    static int httpStatus(ApiError error);
};

}  // namespace http
