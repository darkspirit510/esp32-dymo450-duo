#include <cstring>
#include <string>
#include <vector>

#include "ApiRig.h"
#include "BytesBody.h"
#include "esp_log.h"
#include "http/ApiNames.h"
#include "http/ApiResponse.h"
#include "unity.h"

using diagnostics::LogLevel;
using diagnostics::ResetReason;
using http::ApiNames;

namespace {

constexpr const char* kTapeQuery = "printer=tape&bytesPerRow=2&rows=3&copies=2&media=tape-12&tapeType=0";
const std::vector<uint8_t> kTapeRows = {0x01, 0x02, 0x03, 0x04, 0x05, 0x06};

void assertResponse(int status, const char* body, const http::ApiResponse& response) {
    TEST_ASSERT_EQUAL_STRING(body, response.body.c_str());
    TEST_ASSERT_EQUAL_INT(status, response.status);
}

void assertContains(const char* expected, const std::string& json) {
    TEST_ASSERT_NOT_NULL_MESSAGE(strstr(json.c_str(), expected), (std::string(expected) + " not in " + json).c_str());
}

http::ApiResponse putVerbose(ApiRig& rig, const std::string& json) {
    BytesBody body(std::vector<uint8_t>(json.begin(), json.end()));
    return rig.diagnosticsApi.putVerbose(json.size(), body);
}

/// The rig's Device log as the ESP_LOG output, for as long as it lives.
class InstalledLog {
public:
    explicit InstalledLog(
        ApiRig& rig
    )
        : rig_(rig) {
        rig_.log.install();
    }

    ~InstalledLog() {
        rig_.log.uninstall();
        rig_.log.setVerbose(false);
    }

    InstalledLog(const InstalledLog&) = delete;
    InstalledLog& operator=(const InstalledLog&) = delete;

private:
    ApiRig& rig_;
};

}  // namespace

void test_diagnostics_before_any_job_reports_the_reset_reason_uptime_and_boot() {
    ApiRig rig;
    rig.run(1500);

    assertResponse(200,
                   R"({"resetReason":"power-on","uptimeMs":101500,"bootId":"b7f2","verbose":false,"jobs":[]})",
                   rig.diagnosticsApi.diagnostics());
}

void test_diagnostics_lists_each_ended_job_with_its_end_time() {
    ApiRig rig;
    BytesBody body(kTapeRows);
    rig.api.print(kTapeQuery, kTapeRows.size(), body);
    rig.run(3000);

    assertContains(R"("jobs":[{"id":"b7f2-1","printer":"tape","media":"tape-12","copies":2,"copiesSent":2,)"
                   R"("state":"done","error":null,"uptimeMs":)",
                   rig.diagnosticsApi.diagnostics().body);
}

void test_the_device_log_comes_back_after_a_sequence_number() {
    ApiRig rig;
    rig.run(500);
    const InstalledLog installed(rig);
    ESP_LOGI("main", "first line");
    ESP_LOGW("job", "second \"line\"");

    const auto all = rig.diagnosticsApi.logs("after=0");
    const auto later = rig.diagnosticsApi.logs("after=1");

    TEST_ASSERT_EQUAL_INT(200, all.status);
    assertResponse(200,
                   R"({"bootId":"b7f2","entries":[)"
                   R"({"seq":1,"uptimeMs":100500,"level":"info","tag":"main","msg":"first line"},)"
                   R"({"seq":2,"uptimeMs":100500,"level":"warn","tag":"job","msg":"second \"line\""}],)"
                   R"("next":2,"dropped":0})",
                   all);
    assertContains(R"("entries":[{"seq":2,)", later.body);
    assertContains(R"(}],"next":2,"dropped":0})", later.body);
}

void test_logs_without_after_start_at_the_beginning() {
    ApiRig rig;
    const InstalledLog installed(rig);
    ESP_LOGI("main", "only line");

    assertContains(R"("entries":[{"seq":1,)", rig.diagnosticsApi.logs("").body);
}

void test_logs_report_lines_dropped_before_the_reader_got_them() {
    ApiRig rig;
    const InstalledLog installed(rig);
    for (int i = 0; i < 400; i++) {
        ESP_LOGI("fill", "line %d of the log that overflows the small test ring", i);
    }

    const std::string body = rig.diagnosticsApi.logs("after=0").body;

    assertContains(R"("next":400,"dropped":)", body);
    TEST_ASSERT_NULL(strstr(body.c_str(), R"("dropped":0})"));
}

void test_logs_with_an_after_that_is_not_plain_digits_is_a_bad_request() {
    ApiRig rig;

    assertResponse(400, R"({"error":"bad-request"})", rig.diagnosticsApi.logs("after=-1"));
    assertResponse(400, R"({"error":"bad-request"})", rig.diagnosticsApi.logs("after=soon"));
}

void test_verbose_logging_is_switched_on_and_off() {
    ApiRig rig;
    const InstalledLog installed(rig);

    assertResponse(200, "{}", putVerbose(rig, R"({ "verbose": true })"));
    ESP_LOGD("main", "debug detail");

    assertContains(R"("verbose":true)", rig.diagnosticsApi.diagnostics().body);
    assertContains("debug detail", rig.diagnosticsApi.logs("after=0").body);

    assertResponse(200, "{}", putVerbose(rig, R"({"verbose":false})"));

    assertContains(R"("verbose":false)", rig.diagnosticsApi.diagnostics().body);
}

void test_a_verbose_body_that_is_not_the_expected_json_is_a_bad_request() {
    ApiRig rig;

    assertResponse(400, R"({"error":"bad-request"})", putVerbose(rig, R"({"verbose":"yes"})"));
    assertResponse(400, R"({"error":"bad-request"})", putVerbose(rig, R"({"debug":true})"));
    assertResponse(400, R"({"error":"bad-request"})", putVerbose(rig, "true"));
    TEST_ASSERT_FALSE(rig.log.verbose());
}

void test_every_reset_reason_has_a_fixed_kebab_case_name() {
    TEST_ASSERT_EQUAL_STRING("unknown", ApiNames::of(ResetReason::Unknown).data());
    TEST_ASSERT_EQUAL_STRING("power-on", ApiNames::of(ResetReason::PowerOn).data());
    TEST_ASSERT_EQUAL_STRING("external", ApiNames::of(ResetReason::External).data());
    TEST_ASSERT_EQUAL_STRING("software", ApiNames::of(ResetReason::Software).data());
    TEST_ASSERT_EQUAL_STRING("panic", ApiNames::of(ResetReason::Panic).data());
    TEST_ASSERT_EQUAL_STRING("interrupt-watchdog", ApiNames::of(ResetReason::InterruptWatchdog).data());
    TEST_ASSERT_EQUAL_STRING("task-watchdog", ApiNames::of(ResetReason::TaskWatchdog).data());
    TEST_ASSERT_EQUAL_STRING("watchdog", ApiNames::of(ResetReason::Watchdog).data());
    TEST_ASSERT_EQUAL_STRING("deep-sleep", ApiNames::of(ResetReason::DeepSleep).data());
    TEST_ASSERT_EQUAL_STRING("brownout", ApiNames::of(ResetReason::Brownout).data());
    TEST_ASSERT_EQUAL_STRING("sdio", ApiNames::of(ResetReason::Sdio).data());
    TEST_ASSERT_EQUAL_STRING("usb", ApiNames::of(ResetReason::Usb).data());
    TEST_ASSERT_EQUAL_STRING("jtag", ApiNames::of(ResetReason::Jtag).data());
    TEST_ASSERT_EQUAL_STRING("efuse", ApiNames::of(ResetReason::Efuse).data());
    TEST_ASSERT_EQUAL_STRING("power-glitch", ApiNames::of(ResetReason::PowerGlitch).data());
    TEST_ASSERT_EQUAL_STRING("cpu-lockup", ApiNames::of(ResetReason::CpuLockup).data());
}

void test_every_log_level_has_its_name() {
    TEST_ASSERT_EQUAL_STRING("error", ApiNames::of(LogLevel::Error).data());
    TEST_ASSERT_EQUAL_STRING("warn", ApiNames::of(LogLevel::Warn).data());
    TEST_ASSERT_EQUAL_STRING("info", ApiNames::of(LogLevel::Info).data());
    TEST_ASSERT_EQUAL_STRING("debug", ApiNames::of(LogLevel::Debug).data());
    TEST_ASSERT_EQUAL_STRING("verbose", ApiNames::of(LogLevel::Verbose).data());
}

void runDiagnosticsApiTests() {
    RUN_TEST(test_diagnostics_before_any_job_reports_the_reset_reason_uptime_and_boot);
    RUN_TEST(test_diagnostics_lists_each_ended_job_with_its_end_time);
    RUN_TEST(test_the_device_log_comes_back_after_a_sequence_number);
    RUN_TEST(test_logs_without_after_start_at_the_beginning);
    RUN_TEST(test_logs_report_lines_dropped_before_the_reader_got_them);
    RUN_TEST(test_logs_with_an_after_that_is_not_plain_digits_is_a_bad_request);
    RUN_TEST(test_verbose_logging_is_switched_on_and_off);
    RUN_TEST(test_a_verbose_body_that_is_not_the_expected_json_is_a_bad_request);
    RUN_TEST(test_every_reset_reason_has_a_fixed_kebab_case_name);
    RUN_TEST(test_every_log_level_has_its_name);
}
