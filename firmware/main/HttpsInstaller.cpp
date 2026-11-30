#include "HttpsInstaller.h"

#include "HttpsImageStream.h"
#include "esp_log.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "sdkconfig.h"

namespace {

constexpr const char* kTag = "ota";
/// TLS with the certificate bundle needs more than the default task stack.
constexpr uint32_t kStackBytes = 10240;

}  // namespace

HttpsInstaller::HttpsInstaller(
    ota::Updater& updater
)
    : updater_(updater) {}

bool HttpsInstaller::start(const std::string& tag) {
    // Only one install runs at a time (the Updater is reserved), so one URL is enough.
    url_ = "https://github.com/" CONFIG_DYMO_UPDATE_REPO "/releases/download/" + tag + "/firmware.bin";
    return xTaskCreate(&HttpsInstaller::run, "ota_install", kStackBytes, this, 5, nullptr) == pdPASS;
}

void HttpsInstaller::run(void* arg) {
    auto* self = static_cast<HttpsInstaller*>(arg);
    {
        HttpsImageStream stream(self->url_);
        const auto result = self->updater_.run(stream);
        if (!result) {
            ESP_LOGW(kTag, "install failed");
        }
    }
    vTaskDelete(nullptr);
}
