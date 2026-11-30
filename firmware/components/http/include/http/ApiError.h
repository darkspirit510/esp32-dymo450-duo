#pragma once

namespace http {

/// The designer API's error codes, sent as `{ "error": "<code>" }`.
enum class ApiError {
    BadRequest,
    BadGeometry,
    TooLarge,
    Busy,
    PrinterDisconnected,
    InvalidHostname,
    InvalidNtpServer,
    NoJob,
    UnknownMedia,
    OutOfRange,
    OtaWrongImage,
    OtaNoInternet,
    OtaDownloadFailed,
    OtaVerifyFailed,
};

}  // namespace http
