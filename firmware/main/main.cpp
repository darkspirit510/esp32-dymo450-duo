#include <mutex>

#include "NetifNetworkInfo.h"
#include "NvsLastMediaStore.h"
#include "UptimeClock.h"
#include "assets/AssetResponder.h"
#include "esp_app_desc.h"
#include "esp_event.h"
#include "esp_log.h"
#include "esp_netif.h"
#include "esp_random.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "http/DesignerApi.h"
#include "http/HttpServer.h"
#include "nvs_flash.h"
#include "printer/JobIdGenerator.h"
#include "printer/PrinterCore.h"
#include "printer_usb/UsbHostTransport.h"
#include "settings/LastMediaRecorder.h"
#include "usb/usb_host.h"
#include "web_assets/EmbeddedAssets.h"

namespace {

constexpr const char* kTag = "main";
/// One pass of the printer task: USB events, then the status poller and job runner.
constexpr TickType_t kPrinterPass = pdMS_TO_TICKS(10);

printer_usb::UsbHostTransport* usbTransport = nullptr;
printer::PrinterCore* printerCore = nullptr;

void initNvs() {
    esp_err_t err = nvs_flash_init();
    if (err == ESP_ERR_NVS_NO_FREE_PAGES || err == ESP_ERR_NVS_NEW_VERSION_FOUND) {
        ESP_LOGW(kTag, "NVS unreadable (%s), erasing", esp_err_to_name(err));
        ESP_ERROR_CHECK(nvs_flash_erase());
        err = nvs_flash_init();
    }
    ESP_ERROR_CHECK(err);
}

/// The USB host library's own event loop.
void usbDaemon(void*) {
    while (true) {
        uint32_t flags = 0;
        usb_host_lib_handle_events(portMAX_DELAY, &flags);
    }
}

/// Delivers USB events and ticks the core under its mutex, then sleeps unlocked so HTTP requests get in.
void printerTask(void*) {
    while (true) {
        {
            const std::lock_guard<std::mutex> lock(printerCore->mutex());
            usbTransport->handleEvents(0);
            printerCore->tick();
        }
        vTaskDelay(kPrinterPass);
    }
}

}  // namespace

extern "C" void app_main(void) {
    const char* version = esp_app_get_description()->version;
    ESP_LOGI(kTag, "DYMO label designer %s (web %s)", version, web_assets::kWebVersion);

    initNvs();
    ESP_ERROR_CHECK(esp_netif_init());
    ESP_ERROR_CHECK(esp_event_loop_create_default());

    static const UptimeClock clock;
    static printer_usb::UsbHostTransport transport;
    static printer::PrinterCore core(transport, clock, printer::JobIdGenerator::bootIdFrom(esp_random()));
    static NvsLastMediaStore lastMediaStore;
    static settings::LastMediaRecorder lastMedia(lastMediaStore);
    core.runner().setObserver(&lastMedia);
    usbTransport = &transport;
    printerCore = &core;

    usb_host_config_t host{};
    host.intr_flags = ESP_INTR_FLAG_LEVEL1;
    ESP_ERROR_CHECK(usb_host_install(&host));
    xTaskCreate(usbDaemon, "usb_daemon", 4096, nullptr, 5, nullptr);
    ESP_ERROR_CHECK(transport.start());
    xTaskCreate(printerTask, "printer", 6144, nullptr, 5, nullptr);

    static NetifNetworkInfo network;
    static http::DesignerApi api(core, lastMedia, network, version);
    static const assets::AssetResponder responder{web_assets::embeddedAssets()};
    static http::HttpServer server(responder, api);
    ESP_ERROR_CHECK(server.start());
}
