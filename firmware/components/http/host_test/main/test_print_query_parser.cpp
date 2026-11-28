#include <cstddef>
#include <string>
#include <string_view>

#include "http/PrintQueryParser.h"
#include "unity.h"

using http::ApiError;
using http::PrintQueryParser;
using printer::Printer;

namespace {

constexpr std::string_view kTape = "printer=tape&bytesPerRow=8&rows=283&copies=2&media=tape-12&tapeType=0";
constexpr size_t kTapeBody = 8 * 283;

void assertRefused(ApiError expected, std::string_view query, size_t contentLength) {
    const auto request = PrintQueryParser::parse(query, contentLength);
    TEST_ASSERT_FALSE_MESSAGE(request.has_value(), "accepted");
    TEST_ASSERT_EQUAL_INT(static_cast<int>(expected), static_cast<int>(request.error()));
}

}  // namespace

void test_the_spec_tape_example_parses() {
    const auto request = PrintQueryParser::parse(kTape, kTapeBody);

    TEST_ASSERT_TRUE_MESSAGE(request.has_value(), "refused");
    TEST_ASSERT_EQUAL_INT(static_cast<int>(Printer::Tape), static_cast<int>(request->printer));
    TEST_ASSERT_EQUAL_UINT8(8, request->bytesPerRow);
    TEST_ASSERT_EQUAL_UINT32(283, request->rows);
    TEST_ASSERT_EQUAL_UINT8(2, request->copies);
    TEST_ASSERT_EQUAL_STRING("tape-12", request->media.c_str());
    TEST_ASSERT_EQUAL_UINT8(0, request->tapeType);
    TEST_ASSERT_EQUAL_size_t(0, request->raster.size());
}

void test_a_label_query_takes_the_page_length() {
    const auto request = PrintQueryParser::parse(
        "printer=label&bytesPerRow=84&rows=1000&copies=1&media=paper-28x89&pageLength=1050", 84 * 1000);

    TEST_ASSERT_TRUE_MESSAGE(request.has_value(), "refused");
    TEST_ASSERT_EQUAL_INT(static_cast<int>(Printer::Label), static_cast<int>(request->printer));
    TEST_ASSERT_EQUAL_UINT8(84, request->bytesPerRow);
    TEST_ASSERT_EQUAL_UINT16(1050, request->pageLength);
    TEST_ASSERT_EQUAL_STRING("paper-28x89", request->media.c_str());
}

void test_a_body_that_is_not_bytes_per_row_times_rows_is_bad_geometry() {
    assertRefused(ApiError::BadGeometry, kTape, kTapeBody - 1);
    assertRefused(ApiError::BadGeometry, kTape, kTapeBody + 1);
}

void test_rows_wider_than_the_head_are_bad_geometry() {
    assertRefused(
        ApiError::BadGeometry, "printer=tape&bytesPerRow=17&rows=10&copies=1&media=tape-24&tapeType=0", 170);
    assertRefused(
        ApiError::BadGeometry, "printer=label&bytesPerRow=85&rows=10&copies=1&media=paper-28x89&pageLength=10", 850);
}

void test_an_empty_raster_is_bad_geometry() {
    assertRefused(ApiError::BadGeometry, "printer=tape&bytesPerRow=0&rows=10&copies=1&media=tape-12&tapeType=0", 0);
    assertRefused(ApiError::BadGeometry, "printer=tape&bytesPerRow=8&rows=0&copies=1&media=tape-12&tapeType=0", 0);
}

void test_the_longest_tape_is_accepted_and_one_row_more_is_too_large() {
    const auto longest =
        PrintQueryParser::parse("printer=tape&bytesPerRow=16&rows=23040&copies=1&media=tape-24&tapeType=0", 368640);
    TEST_ASSERT_TRUE_MESSAGE(longest.has_value(), "longest legal job refused");

    assertRefused(
        ApiError::TooLarge, "printer=tape&bytesPerRow=16&rows=23041&copies=1&media=tape-24&tapeType=0", 368656);
}

void test_bad_geometry_is_checked_before_too_large() {
    assertRefused(
        ApiError::BadGeometry, "printer=tape&bytesPerRow=16&rows=23041&copies=1&media=tape-24&tapeType=0", 368655);
}

void test_too_large_is_checked_before_bad_copies() {
    assertRefused(
        ApiError::TooLarge, "printer=tape&bytesPerRow=16&rows=23041&copies=0&media=tape-24&tapeType=0", 368656);
}

void test_copies_outside_one_to_99_are_a_bad_request() {
    for (const auto* copies : {"0", "100", "", "-1", "+2", "2x", "0x02"}) {
        const std::string query =
            std::string("printer=tape&bytesPerRow=8&rows=283&copies=") + copies + "&media=tape-12&tapeType=0";
        TEST_MESSAGE(query.c_str());
        assertRefused(ApiError::BadRequest, query, kTapeBody);
    }
    TEST_ASSERT_TRUE(PrintQueryParser::parse(
        "printer=tape&bytesPerRow=8&rows=283&copies=99&media=tape-12&tapeType=0", kTapeBody).has_value());
}

void test_each_missing_parameter_is_a_bad_request() {
    assertRefused(ApiError::BadRequest, "bytesPerRow=8&rows=283&copies=2&media=tape-12&tapeType=0", kTapeBody);
    assertRefused(ApiError::BadRequest, "printer=tape&rows=283&copies=2&media=tape-12&tapeType=0", kTapeBody);
    assertRefused(ApiError::BadRequest, "printer=tape&bytesPerRow=8&copies=2&media=tape-12&tapeType=0", kTapeBody);
    assertRefused(ApiError::BadRequest, "printer=tape&bytesPerRow=8&rows=283&media=tape-12&tapeType=0", kTapeBody);
    assertRefused(ApiError::BadRequest, "printer=tape&bytesPerRow=8&rows=283&copies=2&tapeType=0", kTapeBody);
    assertRefused(ApiError::BadRequest, "printer=tape&bytesPerRow=8&rows=283&copies=2&media=tape-12", kTapeBody);
    assertRefused(ApiError::BadRequest, "printer=label&bytesPerRow=8&rows=283&copies=2&media=paper-28x89", kTapeBody);
    assertRefused(ApiError::BadRequest, "", 0);
}

void test_an_unknown_or_repeated_parameter_is_a_bad_request() {
    assertRefused(ApiError::BadRequest, std::string(kTape) + "&colour=red", kTapeBody);
    assertRefused(ApiError::BadRequest, std::string(kTape) + "&copies=3", kTapeBody);
    assertRefused(ApiError::BadRequest, std::string(kTape) + "&", kTapeBody);
    assertRefused(ApiError::BadRequest, std::string(kTape) + "&flag", kTapeBody);
}

void test_the_other_printers_parameter_is_a_bad_request() {
    assertRefused(ApiError::BadRequest, std::string(kTape) + "&pageLength=300", kTapeBody);
    assertRefused(
        ApiError::BadRequest,
        "printer=label&bytesPerRow=8&rows=283&copies=2&media=paper-28x89&pageLength=300&tapeType=0", kTapeBody);
}

void test_an_unknown_printer_or_a_malformed_number_is_a_bad_request() {
    assertRefused(ApiError::BadRequest, "printer=Tape&bytesPerRow=8&rows=283&copies=2&media=tape-12&tapeType=0", kTapeBody);
    assertRefused(ApiError::BadRequest, "printer=tape&bytesPerRow=8.0&rows=283&copies=2&media=tape-12&tapeType=0", kTapeBody);
    assertRefused(ApiError::BadRequest, "printer=tape&bytesPerRow=8&rows=283&copies=2&media=tape-12&tapeType=256", kTapeBody);
    assertRefused(
        ApiError::BadRequest,
        "printer=label&bytesPerRow=8&rows=283&copies=2&media=paper-28x89&pageLength=65536", kTapeBody);
    assertRefused(
        ApiError::BadRequest, "printer=label&bytesPerRow=8&rows=283&copies=2&media=paper-28x89&pageLength=0", kTapeBody);
}

void test_media_must_be_a_slug_of_the_printer_it_names() {
    for (const auto* media : {"", "paper-28x89", "tape-", "Tape-12", "tape-12%20", "tape_12", "tape-12/../x",
                              "tape-1234567890123456789012345678"}) {
        const std::string query =
            std::string("printer=tape&bytesPerRow=8&rows=283&copies=2&media=") + media + "&tapeType=0";
        TEST_MESSAGE(query.c_str());
        assertRefused(ApiError::BadRequest, query, kTapeBody);
    }
    assertRefused(
        ApiError::BadRequest, "printer=label&bytesPerRow=8&rows=283&copies=2&media=tape-12&pageLength=300", kTapeBody);
}

void runPrintQueryParserTests() {
    RUN_TEST(test_the_spec_tape_example_parses);
    RUN_TEST(test_a_label_query_takes_the_page_length);
    RUN_TEST(test_a_body_that_is_not_bytes_per_row_times_rows_is_bad_geometry);
    RUN_TEST(test_rows_wider_than_the_head_are_bad_geometry);
    RUN_TEST(test_an_empty_raster_is_bad_geometry);
    RUN_TEST(test_the_longest_tape_is_accepted_and_one_row_more_is_too_large);
    RUN_TEST(test_bad_geometry_is_checked_before_too_large);
    RUN_TEST(test_too_large_is_checked_before_bad_copies);
    RUN_TEST(test_copies_outside_one_to_99_are_a_bad_request);
    RUN_TEST(test_each_missing_parameter_is_a_bad_request);
    RUN_TEST(test_an_unknown_or_repeated_parameter_is_a_bad_request);
    RUN_TEST(test_the_other_printers_parameter_is_a_bad_request);
    RUN_TEST(test_an_unknown_printer_or_a_malformed_number_is_a_bad_request);
    RUN_TEST(test_media_must_be_a_slug_of_the_printer_it_names);
}
