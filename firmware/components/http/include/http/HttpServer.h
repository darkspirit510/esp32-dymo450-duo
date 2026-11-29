#pragma once

#include <cstdint>

#include "assets/AssetResponder.h"
#include "esp_err.h"
#include "esp_http_server.h"
#include "http/ApiDownload.h"
#include "http/ApiResponse.h"
#include "http/DesignerApi.h"

namespace http {

/// Thin glue between esp_http_server and the pure request classes: the designer API under `/api/`, and the
/// SPA from the embedded asset table for every other GET.
class HttpServer {
public:
    HttpServer(
        const assets::AssetResponder& assets,
        DesignerApi& api
    );

    esp_err_t start(uint16_t port = 80);
    void stop();

private:
    static esp_err_t handleAsset(httpd_req_t* request);
    static esp_err_t handlePrint(httpd_req_t* request);
    static esp_err_t handleCancel(httpd_req_t* request);
    static esp_err_t handleLastJob(httpd_req_t* request);
    static esp_err_t handleStatus(httpd_req_t* request);
    static esp_err_t handleDevice(httpd_req_t* request);
    static esp_err_t handleHostname(httpd_req_t* request);
    static esp_err_t handleForgetWifi(httpd_req_t* request);
    static esp_err_t send(httpd_req_t* request, const ApiResponse& response);
    static esp_err_t sendDownload(httpd_req_t* request, const ApiDownload& download);
    /// Sends the reply to a request with a body; closes the connection if much of the body was left unread.
    static esp_err_t sendAfterBody(httpd_req_t* request, const ApiResponse& response, size_t bytesRead);

    const assets::AssetResponder& assets_;
    DesignerApi& api_;
    httpd_handle_t handle_ = nullptr;
};

}  // namespace http
