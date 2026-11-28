#pragma once

#include <cstddef>
#include <string>
#include <string_view>

#include "http/ApiError.h"
#include "http/ApiResponse.h"
#include "http/BodyReader.h"
#include "http/NetworkInfoSource.h"
#include "printer/PrinterCore.h"
#include "settings/LastMediaRecorder.h"

namespace http {

/// The designer API: `POST /api/print`, `POST /api/print/cancel`, `GET /api/status` and `GET /api/device`,
/// free of esp_http_server. Every call into the printer core holds the core's mutex; the body is read without it.
class DesignerApi {
public:
    DesignerApi(
        printer::PrinterCore& core,
        const settings::LastMediaRecorder& lastMedia,
        NetworkInfoSource& network,
        std::string version
    );

    /// Checks the query in the spec's order before taking the body, then reads `contentLength` bytes
    /// (into PSRAM on the device) and starts the job: `202 { "id": … }`.
    ApiResponse print(std::string_view query, size_t contentLength, BodyReader& body);
    /// `202 {}` when a waiting or sending job was signalled, else `200 {}`.
    ApiResponse cancel();
    /// `printer=tape|label` is required and is handed to the status poller; `now` is accepted for the clock slice.
    ApiResponse status(std::string_view query);
    ApiResponse device();

    static ApiResponse error(ApiError error);

private:
    printer::PrinterCore& core_;
    const settings::LastMediaRecorder& lastMedia_;
    NetworkInfoSource& network_;
    std::string version_;
};

}  // namespace http
