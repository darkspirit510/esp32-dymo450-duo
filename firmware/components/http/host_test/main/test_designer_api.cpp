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

void runDesignerApiTests() {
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
}
