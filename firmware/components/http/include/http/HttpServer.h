#pragma once

#include "assets/AssetResponder.h"
#include "esp_err.h"
#include "esp_http_server.h"

namespace http {

/// Thin glue between esp_http_server and the pure request classes.
class HttpServer {
public:
    explicit HttpServer(
        const assets::AssetResponder& assets
    );

    esp_err_t start();

private:
    static esp_err_t handleAsset(httpd_req_t* request);

    const assets::AssetResponder& assets_;
    httpd_handle_t handle_ = nullptr;
};

}  // namespace http
