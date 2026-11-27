#include "assets/AssetResponder.h"
#include "esp_app_desc.h"
#include "esp_event.h"
#include "esp_log.h"
#include "esp_netif.h"
#include "http/HttpServer.h"
#include "web_assets/EmbeddedAssets.h"

namespace {
constexpr const char* kTag = "main";
}

extern "C" void app_main(void) {
    ESP_LOGI(kTag, "DYMO label designer %s (web %s)", esp_app_get_description()->version, web_assets::kWebVersion);

    ESP_ERROR_CHECK(esp_netif_init());
    ESP_ERROR_CHECK(esp_event_loop_create_default());

    static const assets::AssetResponder responder{web_assets::embeddedAssets()};
    static http::HttpServer server{responder};
    ESP_ERROR_CHECK(server.start());
}
