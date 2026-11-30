#pragma once

#include <cstddef>
#include <string_view>

#include "http/ApiResponse.h"
#include "http/BodyReader.h"
#include "printer/PrinterCore.h"
#include "settings/CalibrationTable.h"

namespace http {

/// The calibration API: `GET /api/calibration` and `PUT /api/calibration/<slug>`, free of esp_http_server.
class CalibrationApi {
public:
    CalibrationApi(
        printer::PrinterCore& core,
        settings::CalibrationTable& calibration
    );

    /// `{ "<slug>": { "across": <dots>, "along": <dots> } }` for every calibrated Media. Not locked while busy.
    ApiResponse all();
    /// `{ "across": …, "along": … }` in whole dots sets one Media; 0/0 resets it. Locked while busy, then
    /// `bad-request` for a body without two whole numbers, `unknown-media` or `out-of-range`.
    ApiResponse put(std::string_view media, size_t contentLength, BodyReader& body);

private:
    printer::PrinterCore& core_;
    settings::CalibrationTable& calibration_;
};

}  // namespace http
