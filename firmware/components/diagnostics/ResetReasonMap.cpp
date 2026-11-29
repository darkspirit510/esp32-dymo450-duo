#include "diagnostics/ResetReasonMap.h"

namespace diagnostics {

ResetReason ResetReasonMap::from(esp_reset_reason_t reason) {
    switch (reason) {
        case ESP_RST_POWERON:
            return ResetReason::PowerOn;
        case ESP_RST_EXT:
            return ResetReason::External;
        case ESP_RST_SW:
            return ResetReason::Software;
        case ESP_RST_PANIC:
            return ResetReason::Panic;
        case ESP_RST_INT_WDT:
            return ResetReason::InterruptWatchdog;
        case ESP_RST_TASK_WDT:
            return ResetReason::TaskWatchdog;
        case ESP_RST_WDT:
            return ResetReason::Watchdog;
        case ESP_RST_DEEPSLEEP:
            return ResetReason::DeepSleep;
        case ESP_RST_BROWNOUT:
            return ResetReason::Brownout;
        case ESP_RST_SDIO:
            return ResetReason::Sdio;
        case ESP_RST_USB:
            return ResetReason::Usb;
        case ESP_RST_JTAG:
            return ResetReason::Jtag;
        case ESP_RST_EFUSE:
            return ResetReason::Efuse;
        case ESP_RST_PWR_GLITCH:
            return ResetReason::PowerGlitch;
        case ESP_RST_CPU_LOCKUP:
            return ResetReason::CpuLockup;
        case ESP_RST_UNKNOWN:
        default:
            return ResetReason::Unknown;
    }
}

}  // namespace diagnostics
