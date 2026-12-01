#pragma once

#include "esp_err.h"
#include "esp_http_server.h"
#include "network/PortalReply.h"
#include "network/SetupPortal.h"
#include "printer/Clock.h"

/// Thin esp_http_server glue for the Setup portal on port 80, while the designer's server is not running.
class PortalServer {
public:
    /// Open client connections at most (esp_http_server's default); the server needs 3 more sockets of its own.
    static constexpr int kMaxOpenSockets = 7;

    PortalServer(
        network::SetupPortal& portal,
        const printer::Clock& clock
    );

    esp_err_t start();
    void stop();

private:
    static esp_err_t handleForm(httpd_req_t* request);
    static esp_err_t handleConnect(httpd_req_t* request);
    static esp_err_t handleRescan(httpd_req_t* request);
    static esp_err_t handleResult(httpd_req_t* request);
    static esp_err_t handleElsewhere(httpd_req_t* request);
    static esp_err_t send(httpd_req_t* request, const network::PortalReply& reply);

    network::SetupPortal& portal_;
    const printer::Clock& clock_;
    httpd_handle_t handle_ = nullptr;
};
