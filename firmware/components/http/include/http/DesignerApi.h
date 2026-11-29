#pragma once

#include <cstddef>
#include <expected>
#include <string>
#include <string_view>

#include "http/ApiDownload.h"
#include "http/ApiError.h"
#include "http/ApiResponse.h"
#include "http/BodyReader.h"
#include "http/NetworkInfoSource.h"
#include "http/WifiReset.h"
#include "printer/PrinterCore.h"
#include "settings/HostnameSetting.h"
#include "settings/LastMediaRecorder.h"

namespace http {

/// The designer API: `POST /api/print`, `POST /api/print/cancel`, `GET /api/status`, `GET /api/device`,
/// `PUT /api/device/hostname` and `POST /api/device/forget-wifi`, free of esp_http_server. Every call into the
/// printer core holds the core's mutex; the body is read without it.
class DesignerApi {
public:
    DesignerApi(
        printer::PrinterCore& core,
        const settings::LastMediaRecorder& lastMedia,
        settings::HostnameSetting& hostname,
        NetworkInfoSource& network,
        WifiReset& wifiReset,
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
    /// `{ "hostname": "…" }`: saved and re-announced over mDNS when it is a DNS label, else `invalid-hostname`.
    /// Locked while busy.
    ApiResponse putHostname(size_t contentLength, BodyReader& body);
    /// `202 {}`, then the Wi-Fi reset; the hostname stays. Locked while busy.
    ApiResponse forgetWifi();
    /// `GET /api/print/last.bin`: one copy's DYMO bytes of the last job, as `job-<id>-<media>.bin`.
    /// `busy` while a job runs, `no-job` unless the last job this boot sent a copy.
    std::expected<ApiDownload, ApiResponse> lastJob();

    static ApiResponse error(ApiError error);

private:
    printer::PrinterCore& core_;
    /// A job is waiting or running, so Device setting changes are refused with `busy`.
    bool busy();

    const settings::LastMediaRecorder& lastMedia_;
    settings::HostnameSetting& hostname_;
    NetworkInfoSource& network_;
    WifiReset& wifiReset_;
    std::string version_;
};

}  // namespace http
