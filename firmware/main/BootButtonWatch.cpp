#include "BootButtonWatch.h"

#include "driver/gpio.h"
#include "esp_log.h"
#include "esp_timer.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"

namespace {

constexpr const char* kTag = "boot_button";
constexpr gpio_num_t kBootPin = GPIO_NUM_0;
constexpr TickType_t kSampleTicks = pdMS_TO_TICKS(50);

}  // namespace

BootButtonWatch::BootButtonWatch(
    WifiManager& wifi
)
    : wifi_(wifi) {}

esp_err_t BootButtonWatch::start() {
    const gpio_config_t config{.pin_bit_mask = 1ULL << kBootPin,
                               .mode = GPIO_MODE_INPUT,
                               .pull_up_en = GPIO_PULLUP_ENABLE,
                               .pull_down_en = GPIO_PULLDOWN_DISABLE,
                               .intr_type = GPIO_INTR_DISABLE};
    const esp_err_t err = gpio_config(&config);
    if (err != ESP_OK) {
        return err;
    }
    if (xTaskCreate(&BootButtonWatch::run, "boot_button", 3072, this, 2, nullptr) != pdPASS) {
        return ESP_ERR_NO_MEM;
    }
    return ESP_OK;
}

void BootButtonWatch::run(void* self) {
    auto* watch = static_cast<BootButtonWatch*>(self);
    while (true) {
        const bool pressed = gpio_get_level(kBootPin) == 0;
        if (watch->hold_.sample(pressed, esp_timer_get_time() / 1000)) {
            ESP_LOGW(kTag, "BOOT held for 5 s");
            watch->wifi_.resetNow();
        }
        vTaskDelay(kSampleTicks);
    }
}
