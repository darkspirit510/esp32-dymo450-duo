#include "http/HttpServer.h"

#include <string>
#include <string_view>

#include "HttpdBodyReader.h"
#include "esp_log.h"
#include "http/StatusLine.h"

namespace http {

namespace {

constexpr const char* kTag = "http";
constexpr const char* kCalibrationPrefix = "/api/calibration/";
/// Handlers run the job runner, JSON building, NVS writes and, for Check now, a TLS request to GitHub; the 4 KB
/// default is far too tight.
constexpr size_t kStackBytes = 12288;
/// A refused upload (print, or an oversized setting body) leaving more unread than this closes the connection: httpd would otherwise drain the whole
/// body (up to the claimed Content-Length) on its only task before serving anyone else.
constexpr size_t kMaxDrainBytes = 16 * 1024;
/// A refused firmware upload (busy, or full-flash.bin after its first 288 bytes) is read to the end up to one app
/// slot, a few seconds on the LAN: closing the socket while the browser still sends would lose the reply and its code.
constexpr size_t kMaxUploadDrainBytes = 0x400000;

std::string header(httpd_req_t* request, const char* name) {
    const size_t length = httpd_req_get_hdr_value_len(request, name);
    if (length == 0) {
        return {};
    }
    std::string value(length + 1, '\0');
    if (httpd_req_get_hdr_value_str(request, name, value.data(), value.size()) != ESP_OK) {
        return {};
    }
    value.resize(length);
    return value;
}

/// The query string without `?`; empty when there is none.
std::string query(httpd_req_t* request) {
    const size_t length = httpd_req_get_url_query_len(request);
    if (length == 0) {
        return {};
    }
    std::string value(length + 1, '\0');
    if (httpd_req_get_url_query_str(request, value.data(), value.size()) != ESP_OK) {
        return {};
    }
    value.resize(length);
    return value;
}

}  // namespace

HttpServer::HttpServer(
    const assets::AssetResponder& assets,
    DesignerApi& api,
    DiagnosticsApi& diagnostics,
    CalibrationApi& calibration,
    OtaApi& ota
)
    : assets_(assets), api_(api), diagnostics_(diagnostics), calibration_(calibration), ota_(ota) {}

esp_err_t HttpServer::start(uint16_t port) {
    httpd_config_t config = HTTPD_DEFAULT_CONFIG();
    config.server_port = port;
    config.stack_size = kStackBytes;
    config.uri_match_fn = httpd_uri_match_wildcard;
    // The default is 8.
    config.max_uri_handlers = 24;
    // Several open pages poll every second; drop the least recently used socket rather than refuse a new one.
    config.lru_purge_enable = true;
    config.max_open_sockets = kMaxOpenSockets;
    esp_err_t err = httpd_start(&handle_, &config);
    if (err != ESP_OK) {
        ESP_LOGE(kTag, "httpd_start failed: %s", esp_err_to_name(err));
        return err;
    }
    // The API routes go first: the asset wildcard would match their GETs otherwise.
    const httpd_uri_t routes[] = {
        {.uri = "/api/print", .method = HTTP_POST, .handler = &HttpServer::handlePrint, .user_ctx = this},
        {.uri = "/api/print/cancel", .method = HTTP_POST, .handler = &HttpServer::handleCancel, .user_ctx = this},
        {.uri = "/api/print/last.bin", .method = HTTP_GET, .handler = &HttpServer::handleLastJob, .user_ctx = this},
        {.uri = "/api/status", .method = HTTP_GET, .handler = &HttpServer::handleStatus, .user_ctx = this},
        {.uri = "/api/device", .method = HTTP_GET, .handler = &HttpServer::handleDevice, .user_ctx = this},
        {.uri = "/api/device/hostname", .method = HTTP_PUT, .handler = &HttpServer::handleHostname, .user_ctx = this},
        {.uri = "/api/device/ntp-server", .method = HTTP_PUT, .handler = &HttpServer::handleNtpServer, .user_ctx = this},
        {.uri = "/api/device/forget-wifi",
         .method = HTTP_POST,
         .handler = &HttpServer::handleForgetWifi,
         .user_ctx = this},
        {.uri = "/api/diagnostics", .method = HTTP_GET, .handler = &HttpServer::handleDiagnostics, .user_ctx = this},
        {.uri = "/api/diagnostics/verbose", .method = HTTP_PUT, .handler = &HttpServer::handleVerbose, .user_ctx = this},
        {.uri = "/api/logs", .method = HTTP_GET, .handler = &HttpServer::handleLogs, .user_ctx = this},
        {.uri = "/api/calibration", .method = HTTP_GET, .handler = &HttpServer::handleCalibration, .user_ctx = this},
        {.uri = "/api/calibration/*",
         .method = HTTP_PUT,
         .handler = &HttpServer::handlePutCalibration,
         .user_ctx = this},
        {.uri = "/api/ota/upload", .method = HTTP_POST, .handler = &HttpServer::handleOtaUpload, .user_ctx = this},
        {.uri = "/api/ota/check", .method = HTTP_POST, .handler = &HttpServer::handleOtaCheck, .user_ctx = this},
        {.uri = "/api/ota/install", .method = HTTP_POST, .handler = &HttpServer::handleOtaInstall, .user_ctx = this},
        {.uri = "/api/ota/ack", .method = HTTP_POST, .handler = &HttpServer::handleOtaAck, .user_ctx = this},
        {.uri = "/*", .method = HTTP_GET, .handler = &HttpServer::handleAsset, .user_ctx = this},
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

void HttpServer::stop() {
    if (handle_ != nullptr) {
        httpd_stop(handle_);
        handle_ = nullptr;
    }
}

bool HttpServer::running() const {
    return handle_ != nullptr;
}

esp_err_t HttpServer::handlePrint(httpd_req_t* request) {
    auto* self = static_cast<HttpServer*>(request->user_ctx);
    HttpdBodyReader body(request);
    const ApiResponse response = self->api_.print(query(request), request->content_len, body);
    return sendAfterBody(request, response, body.bytesRead(), kMaxDrainBytes);
}

esp_err_t HttpServer::handleCancel(httpd_req_t* request) {
    auto* self = static_cast<HttpServer*>(request->user_ctx);
    return send(request, self->api_.cancel());
}

esp_err_t HttpServer::handleLastJob(httpd_req_t* request) {
    auto* self = static_cast<HttpServer*>(request->user_ctx);
    const auto download = self->api_.lastJob();
    if (!download) {
        return send(request, download.error());
    }
    return sendDownload(request, *download);
}

esp_err_t HttpServer::handleStatus(httpd_req_t* request) {
    auto* self = static_cast<HttpServer*>(request->user_ctx);
    return send(request, self->api_.status(query(request)));
}

esp_err_t HttpServer::handleDevice(httpd_req_t* request) {
    auto* self = static_cast<HttpServer*>(request->user_ctx);
    return send(request, self->api_.device());
}

esp_err_t HttpServer::handleHostname(httpd_req_t* request) {
    auto* self = static_cast<HttpServer*>(request->user_ctx);
    HttpdBodyReader body(request);
    const ApiResponse response = self->api_.putHostname(request->content_len, body);
    return sendAfterBody(request, response, body.bytesRead(), kMaxDrainBytes);
}

esp_err_t HttpServer::handleForgetWifi(httpd_req_t* request) {
    auto* self = static_cast<HttpServer*>(request->user_ctx);
    return send(request, self->api_.forgetWifi());
}

esp_err_t HttpServer::handleNtpServer(httpd_req_t* request) {
    auto* self = static_cast<HttpServer*>(request->user_ctx);
    HttpdBodyReader body(request);
    const ApiResponse response = self->api_.putNtpServer(request->content_len, body);
    return sendAfterBody(request, response, body.bytesRead(), kMaxDrainBytes);
}

esp_err_t HttpServer::handleDiagnostics(httpd_req_t* request) {
    auto* self = static_cast<HttpServer*>(request->user_ctx);
    return send(request, self->diagnostics_.diagnostics());
}

esp_err_t HttpServer::handleLogs(httpd_req_t* request) {
    auto* self = static_cast<HttpServer*>(request->user_ctx);
    return send(request, self->diagnostics_.logs(query(request)));
}

esp_err_t HttpServer::handleVerbose(httpd_req_t* request) {
    auto* self = static_cast<HttpServer*>(request->user_ctx);
    HttpdBodyReader body(request);
    const ApiResponse response = self->diagnostics_.putVerbose(request->content_len, body);
    return sendAfterBody(request, response, body.bytesRead(), kMaxDrainBytes);
}

esp_err_t HttpServer::handleCalibration(httpd_req_t* request) {
    auto* self = static_cast<HttpServer*>(request->user_ctx);
    return send(request, self->calibration_.all());
}

esp_err_t HttpServer::handlePutCalibration(httpd_req_t* request) {
    auto* self = static_cast<HttpServer*>(request->user_ctx);
    // The slug is the rest of the path, without the query; the API checks it, a further `/` included.
    std::string_view slug(request->uri);
    slug.remove_prefix(std::string_view(kCalibrationPrefix).size());
    slug = slug.substr(0, slug.find('?'));
    HttpdBodyReader body(request);
    const ApiResponse response = self->calibration_.put(slug, request->content_len, body);
    return sendAfterBody(request, response, body.bytesRead(), kMaxDrainBytes);
}

esp_err_t HttpServer::handleOtaUpload(httpd_req_t* request) {
    auto* self = static_cast<HttpServer*>(request->user_ctx);
    HttpdBodyReader body(request);
    const ApiResponse response = self->ota_.upload(request->content_len, body);
    return sendAfterBody(request, response, body.bytesRead(), kMaxUploadDrainBytes);
}

esp_err_t HttpServer::handleOtaCheck(httpd_req_t* request) {
    auto* self = static_cast<HttpServer*>(request->user_ctx);
    return send(request, self->ota_.check());
}

esp_err_t HttpServer::handleOtaInstall(httpd_req_t* request) {
    auto* self = static_cast<HttpServer*>(request->user_ctx);
    return send(request, self->ota_.install());
}

esp_err_t HttpServer::handleOtaAck(httpd_req_t* request) {
    auto* self = static_cast<HttpServer*>(request->user_ctx);
    return send(request, self->ota_.ack());
}

esp_err_t HttpServer::sendAfterBody(httpd_req_t* request, const ApiResponse& response, size_t bytesRead, size_t maxDrain) {
    if (request->content_len - bytesRead <= maxDrain) {
        return send(request, response);
    }
    httpd_resp_set_hdr(request, "Connection", "close");
    send(request, response);
    // ESP_FAIL makes httpd close the socket instead of reading the rest of the body.
    return ESP_FAIL;
}

esp_err_t HttpServer::send(httpd_req_t* request, const ApiResponse& response) {
    httpd_resp_set_status(request, StatusLine::of(response.status));
    httpd_resp_set_type(request, "application/json");
    httpd_resp_set_hdr(request, "Cache-Control", "no-store");
    return httpd_resp_send(request, response.body.data(), static_cast<ssize_t>(response.body.size()));
}

esp_err_t HttpServer::sendDownload(httpd_req_t* request, const ApiDownload& download) {
    // httpd keeps the header pointer until the response is sent.
    const std::string disposition = "attachment; filename=\"" + download.fileName + "\"";
    httpd_resp_set_status(request, StatusLine::of(200));
    httpd_resp_set_type(request, "application/octet-stream");
    httpd_resp_set_hdr(request, "Content-Disposition", disposition.c_str());
    httpd_resp_set_hdr(request, "Cache-Control", "no-store");
    return httpd_resp_send(
        request, reinterpret_cast<const char*>(download.bytes.data()), static_cast<ssize_t>(download.bytes.size()));
}

esp_err_t HttpServer::handleAsset(httpd_req_t* request) {
    const auto* self = static_cast<const HttpServer*>(request->user_ctx);
    const std::string ifNoneMatch = header(request, "If-None-Match");
    const assets::AssetResponse response = self->assets_.respond(request->uri, ifNoneMatch);

    // httpd keeps pointers until the response is sent, so the header values live in these locals.
    const std::string contentType(response.contentType);
    const std::string contentEncoding(response.contentEncoding);
    const std::string cacheControl(response.cacheControl);
    const std::string etag(response.etag);

    httpd_resp_set_status(request, StatusLine::of(response.status));
    if (!contentType.empty()) {
        httpd_resp_set_type(request, contentType.c_str());
    }
    if (!contentEncoding.empty() && contentEncoding != "identity") {
        httpd_resp_set_hdr(request, "Content-Encoding", contentEncoding.c_str());
    }
    if (!cacheControl.empty()) {
        httpd_resp_set_hdr(request, "Cache-Control", cacheControl.c_str());
    }
    if (!etag.empty()) {
        httpd_resp_set_hdr(request, "ETag", etag.c_str());
    }
    return httpd_resp_send(
        request, reinterpret_cast<const char*>(response.body.data()), static_cast<ssize_t>(response.body.size()));
}

}  // namespace http
