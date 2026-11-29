#include "diagnostics/ResetReasonMap.h"
#include "esp_system.h"
#include "unity.h"

using diagnostics::ResetReason;
using diagnostics::ResetReasonMap;

void test_every_esp_idf_reset_reason_maps_to_its_own_name() {
    TEST_ASSERT_TRUE(ResetReasonMap::from(ESP_RST_UNKNOWN) == ResetReason::Unknown);
    TEST_ASSERT_TRUE(ResetReasonMap::from(ESP_RST_POWERON) == ResetReason::PowerOn);
    TEST_ASSERT_TRUE(ResetReasonMap::from(ESP_RST_EXT) == ResetReason::External);
    TEST_ASSERT_TRUE(ResetReasonMap::from(ESP_RST_SW) == ResetReason::Software);
    TEST_ASSERT_TRUE(ResetReasonMap::from(ESP_RST_PANIC) == ResetReason::Panic);
    TEST_ASSERT_TRUE(ResetReasonMap::from(ESP_RST_INT_WDT) == ResetReason::InterruptWatchdog);
    TEST_ASSERT_TRUE(ResetReasonMap::from(ESP_RST_TASK_WDT) == ResetReason::TaskWatchdog);
    TEST_ASSERT_TRUE(ResetReasonMap::from(ESP_RST_WDT) == ResetReason::Watchdog);
    TEST_ASSERT_TRUE(ResetReasonMap::from(ESP_RST_DEEPSLEEP) == ResetReason::DeepSleep);
    TEST_ASSERT_TRUE(ResetReasonMap::from(ESP_RST_BROWNOUT) == ResetReason::Brownout);
    TEST_ASSERT_TRUE(ResetReasonMap::from(ESP_RST_SDIO) == ResetReason::Sdio);
    TEST_ASSERT_TRUE(ResetReasonMap::from(ESP_RST_USB) == ResetReason::Usb);
    TEST_ASSERT_TRUE(ResetReasonMap::from(ESP_RST_JTAG) == ResetReason::Jtag);
    TEST_ASSERT_TRUE(ResetReasonMap::from(ESP_RST_EFUSE) == ResetReason::Efuse);
    TEST_ASSERT_TRUE(ResetReasonMap::from(ESP_RST_PWR_GLITCH) == ResetReason::PowerGlitch);
    TEST_ASSERT_TRUE(ResetReasonMap::from(ESP_RST_CPU_LOCKUP) == ResetReason::CpuLockup);
}

void test_a_reset_reason_a_later_idf_adds_is_unknown() {
    TEST_ASSERT_TRUE(ResetReasonMap::from(static_cast<esp_reset_reason_t>(ESP_RST_CPU_LOCKUP + 7)) == ResetReason::Unknown);
}

void runResetReasonTests() {
    RUN_TEST(test_every_esp_idf_reset_reason_maps_to_its_own_name);
    RUN_TEST(test_a_reset_reason_a_later_idf_adds_is_unknown);
}
