#include "EspRestart.h"

#include "esp_log.h"
#include "esp_system.h"

namespace {

constexpr const char* kTag = "ota";
constexpr uint64_t kDelayUs = 1000 * 1000;

}  // namespace

void EspRestart::request() {
    ESP_LOGI(kTag, "restarting into the new firmware");
    if (timer_ == nullptr) {
        esp_timer_create_args_t args{};
        args.callback = &EspRestart::restart;
        args.name = "ota_restart";
        if (esp_timer_create(&args, &timer_) != ESP_OK) {
            esp_restart();
        }
    }
    if (esp_timer_start_once(timer_, kDelayUs) != ESP_OK) {
        esp_restart();
    }
}

void EspRestart::restart(void*) {
    esp_restart();
}
