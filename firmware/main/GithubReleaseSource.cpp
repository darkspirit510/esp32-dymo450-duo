#include "GithubReleaseSource.h"

#include <string>

#include "esp_crt_bundle.h"
#include "esp_http_client.h"
#include "esp_log.h"
#include "sdkconfig.h"

namespace {

constexpr const char* kTag = "update";
constexpr const char* kUrl = "https://api.github.com/repos/" CONFIG_DYMO_UPDATE_REPO "/releases/latest";
constexpr int kBufferBytes = 4096;
constexpr int kTimeoutMs = 10000;
/// Release notes can be long; only `tag_name` is needed, and a reply cut here fails to parse as JSON.
constexpr size_t kMaxBody = 64 * 1024;

}  // namespace

std::optional<ota::ReleaseReply> GithubReleaseSource::latest() {
    esp_http_client_config_t config{};
    config.url = kUrl;
    config.crt_bundle_attach = esp_crt_bundle_attach;
    config.buffer_size = kBufferBytes;
    config.buffer_size_tx = kBufferBytes;
    config.timeout_ms = kTimeoutMs;
    esp_http_client_handle_t client = esp_http_client_init(&config);
    if (client == nullptr) {
        return std::nullopt;
    }
    // GitHub's API refuses requests without a User-Agent.
    esp_http_client_set_header(client, "User-Agent", "esp32-dymo450-duo");
    esp_http_client_set_header(client, "Accept", "application/vnd.github+json");

    std::optional<ota::ReleaseReply> reply;
    esp_err_t err = esp_http_client_open(client, 0);
    if (err != ESP_OK) {
        ESP_LOGW(kTag, "GitHub not reachable: %s", esp_err_to_name(err));
    } else if (esp_http_client_fetch_headers(client) < 0) {
        ESP_LOGW(kTag, "GitHub sent no reply");
    } else {
        ota::ReleaseReply received;
        received.status = esp_http_client_get_status_code(client);
        char buffer[1024];
        while (received.body.size() < kMaxBody) {
            const int count = esp_http_client_read(client, buffer, sizeof(buffer));
            if (count <= 0) {
                break;
            }
            received.body.append(buffer, static_cast<size_t>(count));
        }
        ESP_LOGI(kTag, "latest release: HTTP %d, %u bytes", received.status, static_cast<unsigned>(received.body.size()));
        reply = std::move(received);
    }
    esp_http_client_close(client);
    esp_http_client_cleanup(client);
    return reply;
}
