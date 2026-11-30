#include <cstdint>
#include <string>
#include <vector>

#include "ApiRig.h"
#include "BytesBody.h"
#include "http/ApiResponse.h"
#include "printer/DymoEncoder.h"
#include "unity.h"

namespace {

void assertResponse(int status, const char* body, const http::ApiResponse& response) {
    TEST_ASSERT_EQUAL_STRING(body, response.body.c_str());
    TEST_ASSERT_EQUAL_INT(status, response.status);
}

http::ApiResponse put(ApiRig& rig, std::string_view media, const std::string& json) {
    BytesBody body(std::vector<uint8_t>(json.begin(), json.end()));
    return rig.calibrationApi.put(media, json.size(), body);
}

void test_nothing_calibrated_is_an_empty_object() {
    ApiRig rig;

    assertResponse(200, "{}", rig.calibrationApi.all());
}

void test_a_put_offset_is_listed_and_stored() {
    ApiRig rig;

    assertResponse(200, "{}", put(rig, "paper-51x89", R"({ "across": -12, "along": 7 })"));
    assertResponse(200, "{}", put(rig, "tape-12", R"({"along":0,"across":21})"));

    assertResponse(200, R"({"paper-51x89":{"across":-12,"along":7},"tape-12":{"across":21,"along":0}})",
                   rig.calibrationApi.all());
    TEST_ASSERT_EQUAL_size_t(2, rig.calibrationStore.stored.size());
}

void test_zero_zero_resets_a_media() {
    ApiRig rig;
    put(rig, "tape-12", R"({"across":3,"along":0})");

    assertResponse(200, "{}", put(rig, "tape-12", R"({"across":0,"along":0})"));

    assertResponse(200, "{}", rig.calibrationApi.all());
}

void test_offsets_beyond_3_mm_or_along_on_tape_are_out_of_range() {
    ApiRig rig;

    assertResponse(400, R"({"error":"out-of-range"})", put(rig, "tape-12", R"({"across":22,"along":0})"));
    assertResponse(400, R"({"error":"out-of-range"})", put(rig, "tape-12", R"({"across":0,"along":1})"));
    assertResponse(400, R"({"error":"out-of-range"})", put(rig, "paper-28x89", R"({"across":0,"along":-36})"));
    assertResponse(400, R"({"error":"out-of-range"})", put(rig, "paper-28x89", R"({"across":99999999,"along":0})"));

    assertResponse(200, "{}", rig.calibrationApi.all());
}

void test_a_slug_that_is_no_tape_or_paper_slug_is_unknown_media() {
    ApiRig rig;

    assertResponse(400, R"({"error":"unknown-media"})", put(rig, "roll-5", R"({"across":1,"along":0})"));
    assertResponse(400, R"({"error":"unknown-media"})", put(rig, "Tape-12", R"({"across":1,"along":0})"));
    assertResponse(400, R"({"error":"unknown-media"})", put(rig, "", R"({"across":1,"along":0})"));
}

void test_a_body_without_two_whole_numbers_is_a_bad_request() {
    ApiRig rig;

    assertResponse(400, R"({"error":"bad-request"})", put(rig, "tape-12", R"({"across":1})"));
    assertResponse(400, R"({"error":"bad-request"})", put(rig, "tape-12", R"({"across":1.5,"along":0})"));
    assertResponse(400, R"({"error":"bad-request"})", put(rig, "tape-12", R"({"across":1e1,"along":0})"));
    assertResponse(400, R"({"error":"bad-request"})", put(rig, "tape-12", R"({"across":"1","along":0})"));
    assertResponse(400, R"({"error":"bad-request"})", put(rig, "tape-12", R"([1, 0])"));
    assertResponse(400, R"({"error":"bad-request"})", put(rig, "tape-12", ""));
}

void test_a_put_while_a_job_runs_is_busy_but_the_list_still_answers() {
    ApiRig rig;
    rig.fake.removeCassette();
    const std::vector<uint8_t> rows = {0x01};
    BytesBody body(rows);
    rig.api.print("printer=tape&bytesPerRow=1&rows=1&copies=1&media=tape-12&tapeType=0", rows.size(), body);
    rig.run(2000);

    assertResponse(409, R"({"error":"busy"})", put(rig, "tape-12", R"({"across":1,"along":0})"));

    assertResponse(200, "{}", rig.calibrationApi.all());
    TEST_ASSERT_EQUAL_INT(0, rig.calibrationStore.saves);
}

void test_a_print_after_a_put_is_moved_by_the_new_offset() {
    ApiRig rig;
    put(rig, "tape-12", R"({"across":-4,"along":0})");
    const std::vector<uint8_t> rows = {0xf0, 0x00};
    BytesBody body(rows);

    rig.api.print("printer=tape&bytesPerRow=2&rows=1&copies=1&media=tape-12&tapeType=0", rows.size(), body);
    rig.run(2000);

    printer::PrintRequest request;
    request.printer = printer::Printer::Tape;
    request.media = "tape-12";
    request.bytesPerRow = 2;
    request.rows = 1;
    request.raster = rows;
    const auto expected = printer::DymoEncoder().encodeCopy(request, printer::CalibrationOffset{-4, 0});
    const auto sent = rig.fake.jobBytes(ApiRig::kTapeOut);
    TEST_ASSERT_EQUAL_size_t(expected.size(), sent.size());
    TEST_ASSERT_EQUAL_HEX8_ARRAY(expected.data(), sent.data(), expected.size());
}

}  // namespace

void runCalibrationApiTests() {
    RUN_TEST(test_nothing_calibrated_is_an_empty_object);
    RUN_TEST(test_a_put_offset_is_listed_and_stored);
    RUN_TEST(test_zero_zero_resets_a_media);
    RUN_TEST(test_offsets_beyond_3_mm_or_along_on_tape_are_out_of_range);
    RUN_TEST(test_a_slug_that_is_no_tape_or_paper_slug_is_unknown_media);
    RUN_TEST(test_a_body_without_two_whole_numbers_is_a_bad_request);
    RUN_TEST(test_a_put_while_a_job_runs_is_busy_but_the_list_still_answers);
    RUN_TEST(test_a_print_after_a_put_is_moved_by_the_new_offset);
}
