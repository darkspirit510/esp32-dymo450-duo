#include <cstdint>
#include <cstring>
#include <string>
#include <vector>

#include "ApiRig.h"
#include "BytesBody.h"
#include "http/ApiResponse.h"
#include "unity.h"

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

http::ApiResponse printTape(ApiRig& rig) {
    BytesBody body(kTapeRows);
    return rig.api.print(kTapeQuery, kTapeRows.size(), body);
}

http::ApiResponse putHostname(ApiRig& rig, const std::string& json) {
    BytesBody body(std::vector<uint8_t>(json.begin(), json.end()));
    return rig.api.putHostname(json.size(), body);
}

http::ApiResponse putNtpServer(ApiRig& rig, const std::string& json) {
    BytesBody body(std::vector<uint8_t>(json.begin(), json.end()));
    return rig.api.putNtpServer(json.size(), body);
}

}  // namespace

void test_a_print_is_accepted_with_its_job_id_and_sent_to_the_printer() {
    ApiRig rig;

    assertResponse(202, R"({"id":"b7f2-1"})", printTape(rig));
    rig.run(3000);

    // Two copies of ESC @, ESC C, ESC B, ESC D, three rows and the cut.
    TEST_ASSERT_EQUAL_size_t(2 * (2 + 3 + 3 + 3 + 3 * 3 + 2), rig.fake.jobBytes(ApiRig::kTapeOut).size());
    assertContains(R"("state":"done","copies":2,"copiesSent":2)", rig.api.status("printer=tape").body);
}

void test_a_refused_query_answers_its_code_without_reading_the_body() {
    ApiRig rig;
    BytesBody body(kTapeRows);

    assertResponse(400, R"({"error":"bad-geometry"})", rig.api.print(kTapeQuery, 5, body));
    assertResponse(413, R"({"error":"too-large"})",
                   rig.api.print("printer=tape&bytesPerRow=16&rows=23041&copies=1&media=tape-12&tapeType=0",
                                 368656, body));
    assertResponse(400, R"({"error":"bad-request"})",
                   rig.api.print("printer=tape&bytesPerRow=2&rows=3&copies=100&media=tape-12&tapeType=0", 6, body));

    TEST_ASSERT_EQUAL_INT(0, body.reads);
    assertContains(R"("job":null)", rig.api.status("printer=tape").body);
}

void test_a_print_while_a_job_runs_is_busy_and_the_body_is_not_read() {
    ApiRig rig;
    printTape(rig);
    BytesBody second(kTapeRows);

    assertResponse(409, R"({"error":"busy"})", rig.api.print(kTapeQuery, kTapeRows.size(), second));

    TEST_ASSERT_EQUAL_INT(0, second.reads);
}

void test_a_print_with_the_printer_unplugged_is_printer_disconnected() {
    ApiRig rig;
    rig.fake.unplug();
    rig.run(100);

    assertResponse(503, R"({"error":"printer-disconnected"})", printTape(rig));
}

void test_a_body_that_breaks_off_starts_no_job() {
    ApiRig rig;
    BytesBody body(kTapeRows);
    body.breakAfter(4);

    assertResponse(400, R"({"error":"bad-request"})", rig.api.print(kTapeQuery, kTapeRows.size(), body));

    assertContains(R"("busy":false,"job":null)", rig.api.status("printer=tape").body);
}

void test_cancel_with_no_job_is_a_200_no_op() {
    ApiRig rig;

    assertResponse(200, "{}", rig.api.cancel());
}

void test_cancel_discards_a_job_waiting_for_media() {
    ApiRig rig;
    rig.fake.removeCassette();
    printTape(rig);
    rig.run(2000);
    assertContains(R"("state":"waiting-for-media")", rig.api.status("printer=tape").body);

    assertResponse(202, "{}", rig.api.cancel());

    assertContains(R"("busy":false,"job":{"id":"b7f2-1","printer":"tape","media":"tape-12","state":"cancelled")",
                   rig.api.status("printer=tape").body);
    TEST_ASSERT_EQUAL_size_t(0, rig.fake.jobBytes(ApiRig::kTapeOut).size());
}

void test_cancel_flags_a_sending_job_to_stop_after_the_current_copy() {
    ApiRig rig;
    BytesBody body(kTapeRows);
    rig.api.print("printer=tape&bytesPerRow=2&rows=3&copies=5&media=tape-12&tapeType=0", 6, body);
    // The fake takes one copy per printer pass; step until the first copy is out.
    for (int pass = 0; pass < 30 && !strstr(rig.api.status("printer=tape").body.c_str(), R"("copiesSent":1)"); pass++) {
        rig.run(100);
    }
    assertContains(R"("state":"sending","copies":5,"copiesSent":1)", rig.api.status("printer=tape").body);

    assertResponse(202, "{}", rig.api.cancel());
    rig.run(1000);

    const std::string status = rig.api.status("printer=tape").body;
    assertContains(R"("state":"cancelled","copies":5,"copiesSent":2)", status);
    assertContains(R"("busy":false)", status);
}

void test_status_reports_the_printer_core_the_version_and_the_uptime() {
    ApiRig rig;
    rig.run(1500);

    const auto response = rig.api.status("printer=tape&now=1795000000000");

    TEST_ASSERT_EQUAL_INT(200, response.status);
    assertContains(R"({"connected":true,"checked":"tape","label":{"state":"not-checked"},"tape":{"state":"ready"},)"
                   R"("busy":false,"job":null,"version":"142-gabc1234","uptimeMs":101500,)",
                   response.body);
}

void test_status_asks_the_poller_for_the_printer_named() {
    ApiRig rig;
    rig.run(1500);

    rig.api.status("printer=label");
    rig.run(1500);

    assertContains(R"("checked":"label","label":{"state":"ready"},"tape":{"state":"not-checked"})",
                   rig.api.status("printer=label").body);
}

void test_status_without_a_valid_printer_is_a_bad_request() {
    ApiRig rig;

    assertResponse(400, R"({"error":"bad-request"})", rig.api.status(""));
    assertResponse(400, R"({"error":"bad-request"})", rig.api.status("printer=both"));
    assertResponse(400, R"({"error":"bad-request"})", rig.api.status("printer=tape&now=soon"));
}

void test_status_ignores_other_parameters_however_they_are_written() {
    ApiRig rig;

    TEST_ASSERT_EQUAL_INT(200, rig.api.status("printer=tape&_").status);
    TEST_ASSERT_EQUAL_INT(200, rig.api.status("t=1&printer=label&t=2&").status);
    TEST_ASSERT_EQUAL_INT(200, rig.api.status("&printer=tape&now=1795000000000").status);
}

void test_device_reports_the_network_and_the_last_printed_media() {
    ApiRig rig;
    printTape(rig);
    rig.run(3000);

    const auto response = rig.api.device();

    assertResponse(200,
                   R"({"version":"142-gabc1234","hostname":"dymo","ip":"192.0.2.10","ssid":"ExampleWifi","rssi":-58,)"
                   R"("mac":"00:00:5e:00:53:01","ntp":{"configured":"","inUse":null,"lastSyncAgoS":null},)"
                   R"("lastMedia":{"tape":{"media":"tape-12","tapeType":0},"latest":"tape"}})",
                   response);
    TEST_ASSERT_EQUAL_STRING("tape-12", rig.store.stored.tape->media.c_str());
}

void test_status_has_no_time_until_a_browser_sends_now() {
    ApiRig rig;

    assertContains(R"("time":null,"timeSource":"none")", rig.api.status("printer=tape").body);
}

void test_the_browser_now_sets_the_device_clock_until_ntp_syncs() {
    ApiRig rig;

    rig.api.status("printer=tape&now=1795000000000");
    rig.run(1000);

    assertContains(R"("time":1795000001000,"timeSource":"browser")", rig.api.status("printer=tape").body);
}

void test_after_the_first_ntp_sync_the_browser_now_is_ignored() {
    ApiRig rig;
    rig.deviceClock.ntpTime(1795000500000);

    const auto body = rig.api.status("printer=tape&now=1795000000000").body;

    assertContains(R"("time":1795000500000,"timeSource":"ntp")", body);
}

void test_device_reports_the_ntp_server_setting_the_one_in_use_and_the_last_sync() {
    ApiRig rig;
    rig.ntpInfo.inUse = "pool.ntp.org";
    rig.deviceClock.ntpTime(1795000500000);
    rig.run(120000);

    assertContains(R"("ntp":{"configured":"","inUse":"pool.ntp.org","lastSyncAgoS":120},)", rig.api.device().body);
}

void test_a_valid_ntp_server_is_saved_and_sntp_restarted() {
    ApiRig rig;

    assertResponse(200, "{}", putNtpServer(rig, R"({ "ntpServer": "192.0.2.123" })"));

    TEST_ASSERT_EQUAL_STRING("192.0.2.123", rig.ntpStore.stored->c_str());
    TEST_ASSERT_EQUAL_size_t(1, rig.sntp.changes.size());
    assertContains(R"("configured":"192.0.2.123")", rig.api.device().body);
}

void test_an_empty_ntp_server_is_automatic() {
    ApiRig rig;
    putNtpServer(rig, R"({"ntpServer":"time.example.com"})");

    assertResponse(200, "{}", putNtpServer(rig, R"({"ntpServer":""})"));

    assertContains(R"("configured":"")", rig.api.device().body);
}

void test_an_ntp_server_that_is_no_hostname_or_ip_is_invalid_ntp_server() {
    ApiRig rig;

    assertResponse(400, R"({"error":"invalid-ntp-server"})", putNtpServer(rig, R"({"ntpServer":"pool ntp"})"));
    assertResponse(400, R"({"error":"invalid-ntp-server"})", putNtpServer(rig, R"({"ntpServer":"192.0.2.300"})"));

    TEST_ASSERT_EQUAL_INT(0, rig.ntpStore.saves);
    TEST_ASSERT_EQUAL_size_t(0, rig.sntp.changes.size());
}

void test_an_ntp_server_body_that_is_not_the_expected_json_is_a_bad_request() {
    ApiRig rig;

    assertResponse(400, R"({"error":"bad-request"})", putNtpServer(rig, R"({"ntpServer":12})"));
    assertResponse(400, R"({"error":"bad-request"})", putNtpServer(rig, R"({"server":"pool.ntp.org"})"));
    assertResponse(400, R"({"error":"bad-request"})", putNtpServer(rig, "pool.ntp.org"));
}

void test_the_ntp_server_may_change_while_busy() {
    ApiRig rig;
    rig.fake.removeCassette();
    rig.run(1000);
    printTape(rig);
    rig.run(1000);
    assertContains(R"("busy":true)", rig.api.status("printer=tape").body);

    assertResponse(200, "{}", putNtpServer(rig, R"({"ntpServer":"time.example.com"})"));
}

void test_a_valid_hostname_is_saved_announced_and_reported() {
    ApiRig rig;

    assertResponse(200, "{}", putHostname(rig, R"({ "hostname": "shelf-printer" })"));

    TEST_ASSERT_EQUAL_STRING("shelf-printer", rig.hostnameStore.stored->c_str());
    TEST_ASSERT_EQUAL_size_t(1, rig.announcer.announced.size());
    assertContains(R"("hostname":"shelf-printer")", rig.api.device().body);
}

void test_the_hostname_may_come_json_escaped() {
    ApiRig rig;

    assertResponse(200, "{}", putHostname(rig, R"({"hostname":"dymo-2"})"));

    TEST_ASSERT_EQUAL_STRING("dymo-2", rig.hostname.current().c_str());
}

void test_a_hostname_that_is_no_dns_label_is_invalid_hostname() {
    ApiRig rig;

    assertResponse(400, R"({"error":"invalid-hostname"})", putHostname(rig, R"({"hostname":"Shelf Printer"})"));
    assertResponse(400, R"({"error":"invalid-hostname"})", putHostname(rig, R"({"hostname":"-dymo"})"));
    assertResponse(400, R"({"error":"invalid-hostname"})", putHostname(rig, R"({"hostname":""})"));

    TEST_ASSERT_EQUAL_INT(0, rig.hostnameStore.saves);
    TEST_ASSERT_EQUAL_STRING("dymo", rig.hostname.current().c_str());
}

void test_a_hostname_body_that_is_not_the_expected_json_is_a_bad_request() {
    ApiRig rig;

    assertResponse(400, R"({"error":"bad-request"})", putHostname(rig, "hostname=dymo"));
    assertResponse(400, R"({"error":"bad-request"})", putHostname(rig, R"({"hostname":"dymo")"));
    assertResponse(400, R"({"error":"bad-request"})", putHostname(rig, R"({"name":"dymo"})"));
    assertResponse(400, R"({"error":"bad-request"})", putHostname(rig, R"({"hostname":7})"));
    assertResponse(400, R"({"error":"bad-request"})", putHostname(rig, "{\"hostname\":\"" + std::string(600, 'a') + "\"}"));

    TEST_ASSERT_EQUAL_INT(0, rig.hostnameStore.saves);
}

void test_forget_wifi_is_accepted_and_asks_for_the_wi_fi_reset() {
    ApiRig rig;
    putHostname(rig, R"({"hostname":"shelf-printer"})");

    assertResponse(202, "{}", rig.api.forgetWifi());

    TEST_ASSERT_EQUAL_INT(1, rig.wifiReset.requests);
    // Forget Wi-Fi only clears the credentials; the hostname stays.
    TEST_ASSERT_EQUAL_STRING("shelf-printer", rig.hostname.current().c_str());
}

void test_hostname_edits_and_forget_wifi_are_locked_while_busy() {
    ApiRig rig;
    rig.fake.removeCassette();
    printTape(rig);

    assertResponse(409, R"({"error":"busy"})", putHostname(rig, R"({"hostname":"shelf-printer"})"));
    assertResponse(409, R"({"error":"busy"})", rig.api.forgetWifi());

    TEST_ASSERT_EQUAL_INT(0, rig.hostnameStore.saves);
    TEST_ASSERT_EQUAL_INT(0, rig.wifiReset.requests);
}

void test_last_bin_is_one_copy_of_the_last_job_as_the_printer_received_it() {
    ApiRig rig;
    printTape(rig);
    rig.run(3000);
    const std::vector<uint8_t> sent = rig.fake.jobBytes(ApiRig::kTapeOut);
    const std::vector<uint8_t> oneCopy(sent.begin(), sent.begin() + static_cast<std::ptrdiff_t>(sent.size() / 2));

    const auto download = rig.api.lastJob();

    TEST_ASSERT_TRUE(download.has_value());
    TEST_ASSERT_EQUAL_STRING("job-b7f2-1-tape-12.bin", download->fileName.c_str());
    TEST_ASSERT_EQUAL_size_t(oneCopy.size(), download->bytes.size());
    TEST_ASSERT_EQUAL_HEX8_ARRAY(oneCopy.data(), download->bytes.data(), oneCopy.size());
}

void test_last_bin_before_any_job_this_boot_is_no_job() {
    ApiRig rig;

    const auto download = rig.api.lastJob();

    TEST_ASSERT_FALSE(download.has_value());
    assertResponse(404, R"({"error":"no-job"})", download.error());
}

void test_last_bin_after_a_job_that_sent_no_copy_is_no_job() {
    ApiRig rig;
    rig.fake.removeCassette();
    printTape(rig);
    rig.run(2000);
    rig.api.cancel();

    const auto download = rig.api.lastJob();

    TEST_ASSERT_FALSE(download.has_value());
    assertResponse(404, R"({"error":"no-job"})", download.error());
}

void test_last_bin_while_a_job_runs_is_busy() {
    ApiRig rig;
    rig.fake.removeCassette();
    printTape(rig);
    rig.run(2000);

    const auto download = rig.api.lastJob();

    TEST_ASSERT_FALSE(download.has_value());
    assertResponse(409, R"({"error":"busy"})", download.error());
}

void runDesignerApiTests() {
    RUN_TEST(test_a_valid_hostname_is_saved_announced_and_reported);
    RUN_TEST(test_the_hostname_may_come_json_escaped);
    RUN_TEST(test_a_hostname_that_is_no_dns_label_is_invalid_hostname);
    RUN_TEST(test_a_hostname_body_that_is_not_the_expected_json_is_a_bad_request);
    RUN_TEST(test_forget_wifi_is_accepted_and_asks_for_the_wi_fi_reset);
    RUN_TEST(test_hostname_edits_and_forget_wifi_are_locked_while_busy);
    RUN_TEST(test_a_print_is_accepted_with_its_job_id_and_sent_to_the_printer);
    RUN_TEST(test_a_refused_query_answers_its_code_without_reading_the_body);
    RUN_TEST(test_a_print_while_a_job_runs_is_busy_and_the_body_is_not_read);
    RUN_TEST(test_a_print_with_the_printer_unplugged_is_printer_disconnected);
    RUN_TEST(test_a_body_that_breaks_off_starts_no_job);
    RUN_TEST(test_cancel_with_no_job_is_a_200_no_op);
    RUN_TEST(test_cancel_discards_a_job_waiting_for_media);
    RUN_TEST(test_cancel_flags_a_sending_job_to_stop_after_the_current_copy);
    RUN_TEST(test_status_reports_the_printer_core_the_version_and_the_uptime);
    RUN_TEST(test_status_asks_the_poller_for_the_printer_named);
    RUN_TEST(test_status_without_a_valid_printer_is_a_bad_request);
    RUN_TEST(test_status_ignores_other_parameters_however_they_are_written);
    RUN_TEST(test_device_reports_the_network_and_the_last_printed_media);
    RUN_TEST(test_status_has_no_time_until_a_browser_sends_now);
    RUN_TEST(test_the_browser_now_sets_the_device_clock_until_ntp_syncs);
    RUN_TEST(test_after_the_first_ntp_sync_the_browser_now_is_ignored);
    RUN_TEST(test_device_reports_the_ntp_server_setting_the_one_in_use_and_the_last_sync);
    RUN_TEST(test_a_valid_ntp_server_is_saved_and_sntp_restarted);
    RUN_TEST(test_an_empty_ntp_server_is_automatic);
    RUN_TEST(test_an_ntp_server_that_is_no_hostname_or_ip_is_invalid_ntp_server);
    RUN_TEST(test_an_ntp_server_body_that_is_not_the_expected_json_is_a_bad_request);
    RUN_TEST(test_the_ntp_server_may_change_while_busy);
    RUN_TEST(test_last_bin_is_one_copy_of_the_last_job_as_the_printer_received_it);
    RUN_TEST(test_last_bin_before_any_job_this_boot_is_no_job);
    RUN_TEST(test_last_bin_after_a_job_that_sent_no_copy_is_no_job);
    RUN_TEST(test_last_bin_while_a_job_runs_is_busy);
}
