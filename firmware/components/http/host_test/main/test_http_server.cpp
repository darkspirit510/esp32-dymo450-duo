#include <cstdint>
#include <cstring>
#include <string>
#include <vector>

#include "ApiRig.h"
#include "HttpClient.h"
#include "ImageBytes.h"
#include "assets/AssetResponder.h"
#include "http/HttpServer.h"
#include "unity.h"

/*
 * Smoke tests: the glue on the real esp_http_server (linux target), over a socket. One print, one status, one 409.
 */

namespace {

constexpr uint16_t kPort = 8042;
const std::vector<uint8_t> kRows = {0x01, 0x02, 0x03, 0x04, 0x05, 0x06};
const char* kPrint = "/api/print?printer=tape&bytesPerRow=2&rows=3&copies=1&media=tape-12&tapeType=0";

const assets::AssetResponder kNoAssets{std::span<const assets::Asset>()};

void assertContains(const char* expected, const std::string& text) {
    TEST_ASSERT_NOT_NULL_MESSAGE(strstr(text.c_str(), expected), (std::string(expected) + " not in " + text).c_str());
}

/// A rig with the server started on it; stopped again at the end of the test.
class ServedRig {
public:
    ServedRig() : server(kNoAssets, rig.api, rig.diagnosticsApi, rig.calibrationApi, rig.otaApi) {
        TEST_ASSERT_EQUAL_INT(ESP_OK, server.start(kPort));
    }

    ~ServedRig() {
        server.stop();
    }

    ApiRig rig;
    http::HttpServer server;
    HttpClient client{kPort};
};

}  // namespace

void test_smoke_a_print_is_accepted_over_http() {
    ServedRig served;

    const auto response = served.client.exchange("POST", kPrint, kRows);

    TEST_ASSERT_EQUAL_INT(202, response.status);
    TEST_ASSERT_EQUAL_STRING(R"({"id":"b7f2-1"})", response.body.c_str());
    assertContains("Content-Type: application/json", response.headers);
    served.rig.run(2000);
    TEST_ASSERT_EQUAL_size_t(2 + 3 + 3 + 3 + 3 * 3 + 2, served.rig.fake.jobBytes(ApiRig::kTapeOut).size());
}

void test_smoke_the_last_job_downloads_as_a_named_binary_file() {
    ServedRig served;
    TEST_ASSERT_EQUAL_INT(202, served.client.exchange("POST", kPrint, kRows).status);
    served.rig.run(2000);
    const std::vector<uint8_t> sent = served.rig.fake.jobBytes(ApiRig::kTapeOut);

    const auto response = served.client.exchange("GET", "/api/print/last.bin");

    TEST_ASSERT_EQUAL_INT(200, response.status);
    assertContains("Content-Type: application/octet-stream", response.headers);
    assertContains(R"(Content-Disposition: attachment; filename="job-b7f2-1-tape-12.bin")", response.headers);
    TEST_ASSERT_EQUAL_size_t(sent.size(), response.body.size());
    TEST_ASSERT_EQUAL_HEX8_ARRAY(sent.data(), response.body.data(), sent.size());
}

void test_smoke_the_last_job_before_any_print_is_a_json_404() {
    ServedRig served;

    const auto response = served.client.exchange("GET", "/api/print/last.bin");

    TEST_ASSERT_EQUAL_INT(404, response.status);
    TEST_ASSERT_EQUAL_STRING(R"({"error":"no-job"})", response.body.c_str());
    assertContains("Content-Type: application/json", response.headers);
}

void test_smoke_status_answers_json_over_http() {
    ServedRig served;
    served.rig.run(1500);

    const auto response = served.client.exchange("GET", "/api/status?printer=tape&now=1795000000000");

    TEST_ASSERT_EQUAL_INT(200, response.status);
    assertContains(R"({"connected":true,"checked":"tape",)", response.body);
    assertContains(R"("tape":{"state":"ready"})", response.body);
}

void test_smoke_a_second_print_while_busy_is_409() {
    ServedRig served;
    served.rig.fake.removeCassette();
    TEST_ASSERT_EQUAL_INT(202, served.client.exchange("POST", kPrint, kRows).status);

    const auto response = served.client.exchange("POST", kPrint, kRows);

    TEST_ASSERT_EQUAL_INT(409, response.status);
    TEST_ASSERT_EQUAL_STRING(R"({"error":"busy"})", response.body.c_str());
}

void test_smoke_a_refused_large_upload_still_gets_its_409() {
    ServedRig served;
    served.rig.fake.removeCassette();
    TEST_ASSERT_EQUAL_INT(202, served.client.exchange("POST", kPrint, kRows).status);
    const std::vector<uint8_t> large(16 * 4096, 0xaa);

    const auto response = served.client.exchange(
        "POST", "/api/print?printer=tape&bytesPerRow=16&rows=4096&copies=1&media=tape-24&tapeType=0", large);

    TEST_ASSERT_EQUAL_INT(409, response.status);
    TEST_ASSERT_EQUAL_STRING(R"({"error":"busy"})", response.body.c_str());
}

void test_smoke_the_hostname_is_set_over_http() {
    ServedRig served;
    const std::string json = R"({"hostname":"shelf-printer"})";

    const auto response = served.client.exchange("PUT", "/api/device/hostname", {json.begin(), json.end()});

    TEST_ASSERT_EQUAL_INT(200, response.status);
    assertContains(R"("hostname":"shelf-printer")", served.client.exchange("GET", "/api/device").body);
}

void test_smoke_forget_wifi_answers_202_over_http() {
    ServedRig served;

    const auto response = served.client.exchange("POST", "/api/device/forget-wifi");

    TEST_ASSERT_EQUAL_INT(202, response.status);
    TEST_ASSERT_EQUAL_INT(1, served.rig.wifiReset.requests);
}

void test_smoke_the_ntp_server_is_set_over_http() {
    ServedRig served;
    const std::string json = R"({"ntpServer":"time.example.com"})";

    const auto response = served.client.exchange("PUT", "/api/device/ntp-server", {json.begin(), json.end()});

    TEST_ASSERT_EQUAL_INT(200, response.status);
    assertContains(R"("configured":"time.example.com")", served.client.exchange("GET", "/api/device").body);
}

void test_smoke_diagnostics_logs_and_verbose_answer_over_http() {
    ServedRig served;
    const std::string json = R"({"verbose":true})";

    const auto verbose = served.client.exchange("PUT", "/api/diagnostics/verbose", {json.begin(), json.end()});
    const auto diagnostics = served.client.exchange("GET", "/api/diagnostics");
    const auto logs = served.client.exchange("GET", "/api/logs?after=0");

    TEST_ASSERT_EQUAL_INT(200, verbose.status);
    TEST_ASSERT_EQUAL_INT(200, diagnostics.status);
    assertContains(R"("verbose":true)", diagnostics.body);
    assertContains("Content-Type: application/json", logs.headers);
    assertContains(R"({"bootId":"b7f2","entries":[)", logs.body);
    served.rig.log.setVerbose(false);
}

void test_smoke_a_calibration_offset_is_set_and_listed_over_http() {
    ServedRig served;
    const std::string json = R"({"across":-12,"along":7})";

    const auto response = served.client.exchange("PUT", "/api/calibration/paper-51x89", {json.begin(), json.end()});

    TEST_ASSERT_EQUAL_INT(200, response.status);
    const auto listed = served.client.exchange("GET", "/api/calibration");
    TEST_ASSERT_EQUAL_INT(200, listed.status);
    TEST_ASSERT_EQUAL_STRING(R"({"paper-51x89":{"across":-12,"along":7}})", listed.body.c_str());
}

void test_smoke_a_calibration_slug_with_a_query_or_a_slash_is_unknown_media() {
    ServedRig served;
    const std::string json = R"({"across":1,"along":0})";

    const auto withQuery = served.client.exchange("PUT", "/api/calibration/tape-12?x=1", {json.begin(), json.end()});
    const auto withSlash = served.client.exchange("PUT", "/api/calibration/tape-12/x", {json.begin(), json.end()});

    TEST_ASSERT_EQUAL_INT(200, withQuery.status);
    TEST_ASSERT_EQUAL_STRING(R"({"error":"unknown-media"})", withSlash.body.c_str());
}

void test_smoke_a_firmware_upload_takes_the_raw_body_and_checks_the_image() {
    ServedRig served;
    auto bytes = ImageBytes::bootloader();
    bytes.resize(20000, 0xff);

    const auto wrong = served.client.exchange("POST", "/api/ota/upload", bytes);

    TEST_ASSERT_EQUAL_INT(400, wrong.status);
    TEST_ASSERT_EQUAL_STRING(R"({"error":"ota-wrong-image"})", wrong.body.c_str());
    TEST_ASSERT_FALSE(served.rig.flash.begun);

    const auto right = served.client.exchange("POST", "/api/ota/upload", ImageBytes::wholeApp("dymo450duo", "150-gdef5678", 20000));

    TEST_ASSERT_EQUAL_INT(202, right.status);
    TEST_ASSERT_EQUAL_size_t(20000, served.rig.flash.written.size());
    TEST_ASSERT_TRUE(served.rig.flash.booted);
}

void test_smoke_check_install_and_ack_answer_over_http() {
    ServedRig served;
    served.rig.github.unreachable();

    const auto check = served.client.exchange("POST", "/api/ota/check");
    const auto install = served.client.exchange("POST", "/api/ota/install");
    const auto ack = served.client.exchange("POST", "/api/ota/ack");

    TEST_ASSERT_EQUAL_INT(502, check.status);
    TEST_ASSERT_EQUAL_STRING(R"({"error":"ota-no-internet"})", check.body.c_str());
    TEST_ASSERT_EQUAL_INT(400, install.status);
    TEST_ASSERT_EQUAL_INT(200, ack.status);
}

void runHttpServerTests() {
    RUN_TEST(test_smoke_a_firmware_upload_takes_the_raw_body_and_checks_the_image);
    RUN_TEST(test_smoke_check_install_and_ack_answer_over_http);
    RUN_TEST(test_smoke_a_calibration_offset_is_set_and_listed_over_http);
    RUN_TEST(test_smoke_a_calibration_slug_with_a_query_or_a_slash_is_unknown_media);
    RUN_TEST(test_smoke_the_ntp_server_is_set_over_http);
    RUN_TEST(test_smoke_diagnostics_logs_and_verbose_answer_over_http);
    RUN_TEST(test_smoke_the_hostname_is_set_over_http);
    RUN_TEST(test_smoke_forget_wifi_answers_202_over_http);
    RUN_TEST(test_smoke_a_print_is_accepted_over_http);
    RUN_TEST(test_smoke_status_answers_json_over_http);
    RUN_TEST(test_smoke_the_last_job_downloads_as_a_named_binary_file);
    RUN_TEST(test_smoke_the_last_job_before_any_print_is_a_json_404);
    RUN_TEST(test_smoke_a_second_print_while_busy_is_409);
    RUN_TEST(test_smoke_a_refused_large_upload_still_gets_its_409);
}
