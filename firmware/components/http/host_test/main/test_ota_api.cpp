#include <cstring>
#include <string>
#include <vector>

#include "ApiRig.h"
#include "BytesBody.h"
#include "ImageBytes.h"
#include "unity.h"

namespace {

constexpr size_t kImageBytes = 10000;
const std::vector<uint8_t> kRows = {0x01, 0x02, 0x03, 0x04, 0x05, 0x06};
const char* kPrint = "printer=tape&bytesPerRow=2&rows=3&copies=1&media=tape-12&tapeType=0";

std::vector<uint8_t> release150() {
    return ImageBytes::wholeApp("dymo450duo", "150-gdef5678", kImageBytes);
}

http::ApiResponse upload(ApiRig& rig, BytesBody& body, size_t contentLength) {
    return rig.otaApi.upload(contentLength, body);
}

http::ApiResponse upload(ApiRig& rig, const std::vector<uint8_t>& bytes) {
    BytesBody body(bytes);
    return rig.otaApi.upload(bytes.size(), body);
}

http::ApiResponse print(ApiRig& rig) {
    BytesBody body(kRows);
    return rig.api.print(kPrint, kRows.size(), body);
}

std::string status(ApiRig& rig) {
    return rig.api.status("printer=tape").body;
}

void assertContains(const char* expected, const std::string& text) {
    TEST_ASSERT_NOT_NULL_MESSAGE(strstr(text.c_str(), expected), (std::string(expected) + " not in " + text).c_str());
}

}  // namespace

void test_an_uploaded_image_is_written_verified_booted_and_restarted_into() {
    ApiRig rig;
    const auto bytes = release150();

    const auto response = upload(rig, bytes);

    TEST_ASSERT_EQUAL_INT(202, response.status);
    TEST_ASSERT_EQUAL_STRING("{}", response.body.c_str());
    TEST_ASSERT_TRUE(rig.flash.written == bytes);
    TEST_ASSERT_TRUE(rig.flash.booted);
    TEST_ASSERT_EQUAL_INT(1, rig.restart.requests);
    TEST_ASSERT_EQUAL_STRING("150-gdef5678", rig.records.stored->version.c_str());
    assertContains(R"("busy":true)", status(rig));
    assertContains(R"("ota":{"state":"restarting","done":10000,"total":10000,"error":null})", status(rig));
}

void test_full_flash_bin_is_refused_as_the_wrong_image_before_any_flash_write() {
    ApiRig rig;
    auto bytes = ImageBytes::bootloader();
    bytes.resize(kImageBytes, 0xff);

    const auto response = upload(rig, bytes);

    TEST_ASSERT_EQUAL_INT(400, response.status);
    TEST_ASSERT_EQUAL_STRING(R"({"error":"ota-wrong-image"})", response.body.c_str());
    TEST_ASSERT_FALSE(rig.flash.begun);
    TEST_ASSERT_TRUE(rig.flash.written.empty());
    TEST_ASSERT_EQUAL_INT(0, rig.restart.requests);
    assertContains(R"("busy":false)", status(rig));
    assertContains(R"("ota":{"state":"idle","done":0,"total":0,"error":"ota-wrong-image"})", status(rig));
}

void test_another_projects_image_is_the_wrong_image() {
    ApiRig rig;

    const auto response = upload(rig, ImageBytes::wholeApp("other_project", "150-gdef5678", kImageBytes));

    TEST_ASSERT_EQUAL_STRING(R"({"error":"ota-wrong-image"})", response.body.c_str());
    TEST_ASSERT_FALSE(rig.flash.begun);
}

void test_an_image_failing_verification_is_ota_verify_failed_and_never_boots() {
    ApiRig rig;
    rig.flash.verifyFails = true;

    const auto response = upload(rig, release150());

    TEST_ASSERT_EQUAL_INT(400, response.status);
    TEST_ASSERT_EQUAL_STRING(R"({"error":"ota-verify-failed"})", response.body.c_str());
    TEST_ASSERT_FALSE(rig.flash.booted);
    TEST_ASSERT_EQUAL_INT(0, rig.restart.requests);
    assertContains(R"("busy":false)", status(rig));
}

void test_an_upload_larger_than_an_app_slot_is_too_large_and_left_unread() {
    ApiRig rig;
    BytesBody body(release150());

    const auto response = upload(rig, body, rig.flash.capacity() + 1);

    TEST_ASSERT_EQUAL_INT(413, response.status);
    TEST_ASSERT_EQUAL_STRING(R"({"error":"too-large"})", response.body.c_str());
    TEST_ASSERT_EQUAL_INT(0, body.reads);
}

void test_an_upload_that_breaks_off_is_bad_request_and_the_slot_is_dropped() {
    ApiRig rig;
    BytesBody body(release150());
    body.breakAfter(5000);

    const auto response = upload(rig, body, kImageBytes);

    TEST_ASSERT_EQUAL_STRING(R"({"error":"bad-request"})", response.body.c_str());
    TEST_ASSERT_TRUE(rig.flash.aborted);
    TEST_ASSERT_FALSE(rig.flash.booted);
}

void test_a_tape_job_waiting_for_media_blocks_an_upload_before_its_body_is_read() {
    ApiRig rig;
    rig.fake.removeCassette();
    TEST_ASSERT_EQUAL_INT(202, print(rig).status);
    rig.run(1000);
    BytesBody body(release150());

    const auto response = upload(rig, body, kImageBytes);

    TEST_ASSERT_EQUAL_INT(409, response.status);
    TEST_ASSERT_EQUAL_STRING(R"({"error":"busy"})", response.body.c_str());
    TEST_ASSERT_EQUAL_INT(0, body.reads);
}

void test_install_pulls_the_latest_release_and_meanwhile_everything_locked_is_busy() {
    ApiRig rig;
    rig.github.release("v150");
    TEST_ASSERT_EQUAL_INT(200, rig.otaApi.check().status);

    const auto response = rig.otaApi.install();

    TEST_ASSERT_EQUAL_INT(202, response.status);
    TEST_ASSERT_EQUAL_INT(1, static_cast<int>(rig.installer.tags.size()));
    TEST_ASSERT_EQUAL_STRING("v150", rig.installer.tags[0].c_str());
    assertContains(R"("busy":true)", status(rig));
    assertContains(R"("ota":{"state":"downloading")", status(rig));
    TEST_ASSERT_EQUAL_STRING(R"({"error":"busy"})", print(rig).body.c_str());
    TEST_ASSERT_EQUAL_STRING(R"({"error":"busy"})", rig.otaApi.install().body.c_str());
    TEST_ASSERT_EQUAL_STRING(R"({"error":"busy"})", upload(rig, release150()).body.c_str());
    BytesBody hostname(std::vector<uint8_t>{'{', '"', 'h', 'o', 's', 't', 'n', 'a', 'm', 'e', '"', ':', '"', 'x', '"', '}'});
    TEST_ASSERT_EQUAL_STRING(R"({"error":"busy"})", rig.api.putHostname(16, hostname).body.c_str());
    TEST_ASSERT_EQUAL_STRING(R"({"error":"busy"})", rig.api.forgetWifi().body.c_str());
}

void test_install_with_no_known_release_is_bad_request() {
    ApiRig rig;

    const auto response = rig.otaApi.install();

    TEST_ASSERT_EQUAL_INT(400, response.status);
    TEST_ASSERT_EQUAL_STRING(R"({"error":"bad-request"})", response.body.c_str());
    TEST_ASSERT_TRUE(rig.installer.tags.empty());
    assertContains(R"("busy":false)", status(rig));
}

void test_an_install_whose_task_cannot_start_drops_busy_again() {
    ApiRig rig;
    rig.github.release("v150");
    (void)rig.otaApi.check();
    rig.installer.refuses = true;

    const auto response = rig.otaApi.install();

    TEST_ASSERT_EQUAL_INT(502, response.status);
    TEST_ASSERT_EQUAL_STRING(R"({"error":"ota-download-failed"})", response.body.c_str());
    assertContains(R"("busy":false)", status(rig));
    TEST_ASSERT_EQUAL_INT(202, print(rig).status);
}

void test_no_update_starts_while_the_new_app_awaits_its_self_test() {
    ApiRig rig(std::nullopt, true);
    rig.github.release("v150");
    (void)rig.otaApi.check();

    TEST_ASSERT_EQUAL_STRING(R"({"error":"busy"})", upload(rig, release150()).body.c_str());
    TEST_ASSERT_EQUAL_STRING(R"({"error":"busy"})", rig.otaApi.install().body.c_str());
    TEST_ASSERT_FALSE(rig.flash.begun);
    TEST_ASSERT_TRUE(rig.installer.tags.empty());

    rig.lastUpdate.confirm();
    TEST_ASSERT_EQUAL_INT(202, rig.otaApi.install().status);
}

void test_check_now_answers_the_update_and_the_status_carries_it() {
    ApiRig rig;
    rig.github.release("v150");

    const auto response = rig.otaApi.check();

    TEST_ASSERT_EQUAL_INT(200, response.status);
    TEST_ASSERT_EQUAL_STRING(R"({"available":true,"latest":"150","checkedAgoS":0})", response.body.c_str());
    rig.clock.advance(60000);
    assertContains(R"("update":{"available":true,"latest":"150","checkedAgoS":60})", status(rig));
}

void test_check_now_with_no_published_release_is_no_error() {
    ApiRig rig;
    rig.github.none();

    const auto response = rig.otaApi.check();

    TEST_ASSERT_EQUAL_INT(200, response.status);
    TEST_ASSERT_EQUAL_STRING(R"({"available":false,"latest":null,"checkedAgoS":0})", response.body.c_str());
}

void test_check_now_without_internet_is_ota_no_internet() {
    ApiRig rig;
    rig.github.unreachable();

    const auto response = rig.otaApi.check();

    TEST_ASSERT_EQUAL_INT(502, response.status);
    TEST_ASSERT_EQUAL_STRING(R"({"error":"ota-no-internet"})", response.body.c_str());
}

void test_the_last_update_is_reported_until_acknowledged() {
    ApiRig rig(ota::UpdateRecord{"150-gdef5678", "ota_1"});
    assertContains(R"("lastUpdate":{"result":"rolled-back","version":"150-gdef5678"})", status(rig));

    const auto response = rig.otaApi.ack();

    TEST_ASSERT_EQUAL_INT(200, response.status);
    TEST_ASSERT_EQUAL_STRING("{}", response.body.c_str());
    assertContains(R"("lastUpdate":null)", status(rig));
    TEST_ASSERT_FALSE(rig.records.stored.has_value());
}

void runOtaApiTests() {
    RUN_TEST(test_an_uploaded_image_is_written_verified_booted_and_restarted_into);
    RUN_TEST(test_full_flash_bin_is_refused_as_the_wrong_image_before_any_flash_write);
    RUN_TEST(test_another_projects_image_is_the_wrong_image);
    RUN_TEST(test_an_image_failing_verification_is_ota_verify_failed_and_never_boots);
    RUN_TEST(test_an_upload_larger_than_an_app_slot_is_too_large_and_left_unread);
    RUN_TEST(test_an_upload_that_breaks_off_is_bad_request_and_the_slot_is_dropped);
    RUN_TEST(test_a_tape_job_waiting_for_media_blocks_an_upload_before_its_body_is_read);
    RUN_TEST(test_install_pulls_the_latest_release_and_meanwhile_everything_locked_is_busy);
    RUN_TEST(test_install_with_no_known_release_is_bad_request);
    RUN_TEST(test_an_install_whose_task_cannot_start_drops_busy_again);
    RUN_TEST(test_no_update_starts_while_the_new_app_awaits_its_self_test);
    RUN_TEST(test_check_now_answers_the_update_and_the_status_carries_it);
    RUN_TEST(test_check_now_with_no_published_release_is_no_error);
    RUN_TEST(test_check_now_without_internet_is_ota_no_internet);
    RUN_TEST(test_the_last_update_is_reported_until_acknowledged);
}
