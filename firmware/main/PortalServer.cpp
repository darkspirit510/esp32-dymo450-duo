#include "PortalServer.h"

#include <string>

#include "esp_log.h"
#include "http/StatusLine.h"

namespace {

constexpr const char* kTag = "portal_http";
/// The form's three fields fit easily; a longer body is refused unread.
constexpr size_t kMaxForm = 1024;
/// The form pages and a blocking rescan need more than the 4 KB default.
constexpr size_t kStackBytes = 8192;

}  // namespace

PortalServer::PortalServer(
    network::SetupPortal& portal,
    const printer::Clock& clock
)
    : portal_(portal), clock_(clock) {}

esp_err_t PortalServer::start() {
    httpd_config_t config = HTTPD_DEFAULT_CONFIG();
    config.stack_size = kStackBytes;
    config.uri_match_fn = httpd_uri_match_wildcard;
    config.lru_purge_enable = true;
    config.max_open_sockets = kMaxOpenSockets;
    esp_err_t err = httpd_start(&handle_, &config);
    if (err != ESP_OK) {
        ESP_LOGE(kTag, "httpd_start failed: %s", esp_err_to_name(err));
        return err;
    }
    // Exact routes first: the wildcard sends everything else (captive-portal probes included) to the form.
    const httpd_uri_t routes[] = {
        {.uri = "/", .method = HTTP_GET, .handler = &PortalServer::handleForm, .user_ctx = this},
        {.uri = "/connect", .method = HTTP_POST, .handler = &PortalServer::handleConnect, .user_ctx = this},
        {.uri = "/rescan", .method = HTTP_POST, .handler = &PortalServer::handleRescan, .user_ctx = this},
        {.uri = "/result", .method = HTTP_GET, .handler = &PortalServer::handleResult, .user_ctx = this},
        {.uri = "/*", .method = HTTP_GET, .handler = &PortalServer::handleElsewhere, .user_ctx = this},
    };
    for (const auto& route : routes) {
        err = httpd_register_uri_handler(handle_, &route);
        if (err != ESP_OK) {
            ESP_LOGE(kTag, "registering %s failed: %s", route.uri, esp_err_to_name(err));
            return err;
        }
    }
    return ESP_OK;
}

void PortalServer::stop() {
    if (handle_ != nullptr) {
        httpd_stop(handle_);
        handle_ = nullptr;
    }
}

esp_err_t PortalServer::handleForm(httpd_req_t* request) {
    return send(request, static_cast<PortalServer*>(request->user_ctx)->portal_.form());
}

esp_err_t PortalServer::handleConnect(httpd_req_t* request) {
    if (request->content_len > kMaxForm) {
        httpd_resp_set_hdr(request, "Connection", "close");
        send(request, {413, {}, "Too large"});
        return ESP_FAIL;
    }
    std::string body(request->content_len, '\0');
    size_t filled = 0;
    while (filled < body.size()) {
        const int count = httpd_req_recv(request, body.data() + filled, body.size() - filled);
        if (count <= 0) {
            return ESP_FAIL;
        }
        filled += static_cast<size_t>(count);
    }
    // The body holds the password: it is handed on, never logged.
    return send(request, static_cast<PortalServer*>(request->user_ctx)->portal_.submit(body));
}

esp_err_t PortalServer::handleRescan(httpd_req_t* request) {
    return send(request, static_cast<PortalServer*>(request->user_ctx)->portal_.rescan());
}

esp_err_t PortalServer::handleResult(httpd_req_t* request) {
    const auto* self = static_cast<PortalServer*>(request->user_ctx);
    return send(request, self->portal_.result(self->clock_.nowMs()));
}

esp_err_t PortalServer::handleElsewhere(httpd_req_t* request) {
    return send(request, static_cast<PortalServer*>(request->user_ctx)->portal_.elsewhere());
}

esp_err_t PortalServer::send(httpd_req_t* request, const network::PortalReply& reply) {
    httpd_resp_set_status(request, http::StatusLine::of(reply.status));
    httpd_resp_set_hdr(request, "Cache-Control", "no-store");
    if (!reply.location.empty()) {
        httpd_resp_set_hdr(request, "Location", reply.location.c_str());
    }
    httpd_resp_set_type(request, "text/html; charset=utf-8");
    return httpd_resp_send(request, reply.body.data(), static_cast<ssize_t>(reply.body.size()));
}
