#include "http/HttpServer.h"

#include <string>

#include "esp_log.h"

namespace http {

namespace {

constexpr const char* kTag = "http";

const char* statusLine(int status) {
    switch (status) {
        case 200:
            return "200 OK";
        case 304:
            return "304 Not Modified";
        default:
            return "404 Not Found";
    }
}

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

}  // namespace

HttpServer::HttpServer(
    const assets::AssetResponder& assets
)
    : assets_(assets) {}

esp_err_t HttpServer::start() {
    httpd_config_t config = HTTPD_DEFAULT_CONFIG();
    config.uri_match_fn = httpd_uri_match_wildcard;
    esp_err_t err = httpd_start(&handle_, &config);
    if (err != ESP_OK) {
        ESP_LOGE(kTag, "httpd_start failed: %s", esp_err_to_name(err));
        return err;
    }
    const httpd_uri_t assetsUri = {
        .uri = "/*",
        .method = HTTP_GET,
        .handler = &HttpServer::handleAsset,
        .user_ctx = this,
    };
    return httpd_register_uri_handler(handle_, &assetsUri);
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

    httpd_resp_set_status(request, statusLine(response.status));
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
