#pragma once

#include <cstdint>

#include "assets/AssetResponder.h"
#include "esp_err.h"
#include "esp_http_server.h"
#include "http/ApiDownload.h"
#include "http/ApiResponse.h"
#include "http/CalibrationApi.h"
#include "http/DesignerApi.h"
#include "http/DiagnosticsApi.h"
#include "http/OtaApi.h"

namespace http {

/// Thin glue between esp_http_server and the pure request classes: the designer API under `/api/`, and the
/// SPA from the embedded asset table for every other GET.
class HttpServer {
public:
    /// Open client connections at most (esp_http_server's default); the server needs 3 more sockets of its own.
    static constexpr int kMaxOpenSockets = 7;

    HttpServer(
        const assets::AssetResponder& assets,
        DesignerApi& api,
        DiagnosticsApi& diagnostics,
        CalibrationApi& calibration,
        OtaApi& ota
    );

    esp_err_t start(uint16_t port = 80);
    void stop();
    /// Started and not stopped: one of the new app's self-test checks.
    bool running() const;

private:
    static esp_err_t handleAsset(httpd_req_t* request);
    static esp_err_t handlePrint(httpd_req_t* request);
    static esp_err_t handleCancel(httpd_req_t* request);
    static esp_err_t handleLastJob(httpd_req_t* request);
    static esp_err_t handleStatus(httpd_req_t* request);
    static esp_err_t handleDevice(httpd_req_t* request);
    static esp_err_t handleHostname(httpd_req_t* request);
    static esp_err_t handleForgetWifi(httpd_req_t* request);
    static esp_err_t handleNtpServer(httpd_req_t* request);
    static esp_err_t handleDiagnostics(httpd_req_t* request);
    static esp_err_t handleLogs(httpd_req_t* request);
    static esp_err_t handleVerbose(httpd_req_t* request);
    static esp_err_t handleCalibration(httpd_req_t* request);
    static esp_err_t handlePutCalibration(httpd_req_t* request);
    static esp_err_t handleOtaUpload(httpd_req_t* request);
    static esp_err_t handleOtaCheck(httpd_req_t* request);
    static esp_err_t handleOtaInstall(httpd_req_t* request);
    static esp_err_t handleOtaAck(httpd_req_t* request);
    static esp_err_t send(httpd_req_t* request, const ApiResponse& response);
    static esp_err_t sendDownload(httpd_req_t* request, const ApiDownload& download);
    /// Sends the reply to a request with a body; closes the connection if more than `maxDrain` bytes of it were left
    /// unread, rather than read them all on httpd's only task.
    static esp_err_t sendAfterBody(httpd_req_t* request, const ApiResponse& response, size_t bytesRead, size_t maxDrain);

    const assets::AssetResponder& assets_;
    DesignerApi& api_;
    DiagnosticsApi& diagnostics_;
    CalibrationApi& calibration_;
    OtaApi& ota_;
    httpd_handle_t handle_ = nullptr;
};

}  // namespace http
