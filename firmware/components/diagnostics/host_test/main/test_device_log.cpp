#include <cstdint>
#include <string>
#include <vector>

#include "ManualClock.h"
#include "UartSpy.h"
#include "diagnostics/DeviceLog.h"
#include "esp_log.h"
#include "unity.h"

using diagnostics::DeviceLog;
using diagnostics::LogEntry;
using diagnostics::LogLevel;

namespace {

constexpr const char* kTag = "test";

/// A Device log over 4 KB, installed on top of a UART spy for as long as it lives.
class LogRig {
public:
    LogRig()
        : storage(4096),
          log(storage, clock) {
        log.install();
    }

    ~LogRig() {
        log.uninstall();
        log.setVerbose(false);
    }

    LogRig(const LogRig&) = delete;
    LogRig& operator=(const LogRig&) = delete;

    /// Every message in the Device log, one per line.
    std::string messages() const {
        std::string text;
        log.readAfter(0, [&](const LogEntry& entry) {
            text += std::string(entry.msg) + "\n";
        });
        return text;
    }

    size_t count() const {
        size_t entries = 0;
        log.readAfter(0, [&](const LogEntry&) {
            entries++;
        });
        return entries;
    }

    UartSpy uart;
    ManualClock clock;
    std::vector<uint8_t> storage;
    DeviceLog log;
};

bool contains(const std::string& text, const char* part) {
    return text.find(part) != std::string::npos;
}

}  // namespace

void test_an_esp_log_line_is_kept_with_its_uptime_and_still_reaches_the_uart() {
    LogRig rig;
    rig.clock.advance(2345);

    ESP_LOGI(kTag, "printer %s plugged in", "450 Duo");

    uint32_t count = 0;
    rig.log.readAfter(0, [&](const LogEntry& entry) {
        count++;
        TEST_ASSERT_EQUAL_UINT32(1, entry.seq);
        TEST_ASSERT_EQUAL_INT64(rig.clock.nowMs(), entry.uptimeMs);
        TEST_ASSERT_TRUE(entry.level == LogLevel::Info);
        TEST_ASSERT_EQUAL_STRING(kTag, std::string(entry.tag).c_str());
        TEST_ASSERT_EQUAL_STRING("printer 450 Duo plugged in", std::string(entry.msg).c_str());
    });
    TEST_ASSERT_EQUAL_UINT32(1, count);
    TEST_ASSERT_TRUE(contains(rig.uart.lines(), "test: printer 450 Duo plugged in"));
}

void test_warnings_and_errors_are_kept_too() {
    LogRig rig;

    ESP_LOGW(kTag, "a warning");
    ESP_LOGE(kTag, "an error");

    const std::string messages = rig.messages();
    TEST_ASSERT_TRUE(contains(messages, "a warning"));
    TEST_ASSERT_TRUE(contains(messages, "an error"));
}

void test_debug_lines_are_kept_only_while_verbose_logging_is_on() {
    LogRig rig;

    ESP_LOGD(kTag, "quiet detail");
    rig.log.setVerbose(true);
    ESP_LOGD(kTag, "verbose detail");
    rig.log.setVerbose(false);
    ESP_LOGD(kTag, "quiet again");

    const std::string messages = rig.messages();
    TEST_ASSERT_FALSE(contains(messages, "quiet detail"));
    TEST_ASSERT_TRUE(contains(messages, "verbose detail"));
    TEST_ASSERT_FALSE(contains(messages, "quiet again"));
    TEST_ASSERT_FALSE(rig.log.verbose());
}

void test_verbose_logging_leaves_the_wi_fi_stack_at_info() {
    LogRig rig;
    rig.log.setVerbose(true);

    ESP_LOGD("wifi", "wifi internals");
    ESP_LOGD("wpa", "supplicant internals");

    TEST_ASSERT_TRUE(rig.log.verbose());
    TEST_ASSERT_FALSE(contains(rig.messages(), "internals"));
}

void test_a_line_written_in_pieces_is_one_entry() {
    LogRig rig;

    esp_log_write(ESP_LOG_INFO, kTag, "I (1) test: first half, ");
    esp_log_write(ESP_LOG_INFO, kTag, "second half\n");

    TEST_ASSERT_EQUAL_size_t(1, rig.count());
    TEST_ASSERT_EQUAL_STRING("first half, second half\n", rig.messages().c_str());
}

void test_logging_while_the_log_is_being_read_reaches_the_uart_without_blocking() {
    LogRig rig;
    ESP_LOGI(kTag, "first");

    rig.log.readAfter(0, [&](const LogEntry&) {
        ESP_LOGI(kTag, "logged from inside a read");
    });

    TEST_ASSERT_TRUE(contains(rig.uart.lines(), "logged from inside a read"));
}

void test_uninstalling_stops_the_capture() {
    LogRig rig;
    rig.log.uninstall();

    ESP_LOGI(kTag, "after uninstall");

    TEST_ASSERT_FALSE(contains(rig.messages(), "after uninstall"));
    TEST_ASSERT_TRUE(contains(rig.uart.lines(), "after uninstall"));
    rig.log.install();
}

void runDeviceLogTests() {
    RUN_TEST(test_an_esp_log_line_is_kept_with_its_uptime_and_still_reaches_the_uart);
    RUN_TEST(test_warnings_and_errors_are_kept_too);
    RUN_TEST(test_debug_lines_are_kept_only_while_verbose_logging_is_on);
    RUN_TEST(test_verbose_logging_leaves_the_wi_fi_stack_at_info);
    RUN_TEST(test_a_line_written_in_pieces_is_one_entry);
    RUN_TEST(test_logging_while_the_log_is_being_read_reaches_the_uart_without_blocking);
    RUN_TEST(test_uninstalling_stops_the_capture);
}
