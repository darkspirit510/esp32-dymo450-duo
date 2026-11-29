#pragma once

namespace diagnostics {

/// Why this boot happened, as the API names it (`resetReason`): a fixed list, never the raw `ESP_RST_*` name.
enum class ResetReason {
    Unknown,
    PowerOn,
    External,
    Software,
    Panic,
    InterruptWatchdog,
    TaskWatchdog,
    Watchdog,
    DeepSleep,
    Brownout,
    Sdio,
    Usb,
    Jtag,
    Efuse,
    PowerGlitch,
    CpuLockup,
};

}  // namespace diagnostics
