#include <algorithm>
#include <cstdint>
#include <fstream>
#include <iterator>
#include <string>
#include <vector>

#include "ApiRig.h"
#include "BytesBody.h"
#include "http/PrintQueryParser.h"
#include "printer/DymoEncoder.h"
#include "unity.h"

using http::PrintQueryParser;
using printer::DymoEncoder;
using printer::Printer;

/*
 * The contract fixture: what the browser sends to `POST /api/print` for "Test" on 12 mm tape, 2 copies.
 * Written by web/src/print/contractFixture.browser.test.ts; this side proves the firmware reads it the same way.
 */

namespace {

std::vector<uint8_t> fixture(const char* name) {
    std::ifstream file(std::string(FIXTURE_DIR) + "/" + name, std::ios::binary);
    TEST_ASSERT_TRUE_MESSAGE(file.good(), name);
    return {std::istreambuf_iterator<char>(file), std::istreambuf_iterator<char>()};
}

std::string query() {
    const auto bytes = fixture("contract-tape-12.query");
    return {bytes.begin(), bytes.end()};
}

bool blankRow(const std::vector<uint8_t>& rows, size_t row) {
    return std::all_of(rows.begin() + static_cast<std::ptrdiff_t>(row * 8),
                       rows.begin() + static_cast<std::ptrdiff_t>(row * 8 + 8), [](uint8_t b) { return b == 0; });
}

/// One copy as the spec's encoder frames it, built by hand around the fixture's rows: up to 50 blank lead
/// rows move to the end (the tape lead shift), the rest go out in order.
std::vector<uint8_t> expectedCopy(const std::vector<uint8_t>& rows) {
    std::vector<uint8_t> copy = {
        0x1b, 0x40,        // ESC @ reset
        0x1b, 0x43, 0x00,  // ESC C tape type 0
        0x1b, 0x42, 0x04,  // ESC B dot tab: (16 - 8) / 2 bytes
        0x1b, 0x44, 0x08,  // ESC D 8 bytes per row
    };
    size_t shift = 0;
    while (shift < DymoEncoder::kTapeLeadShiftRows && blankRow(rows, shift)) {
        shift++;
    }
    TEST_ASSERT_EQUAL_size_t_MESSAGE(50, shift, "the fixture has at least 50 blank lead rows");
    for (size_t row = shift; row < 283; row++) {
        copy.push_back(0x16);  // SYN, then the row as sent
        copy.insert(copy.end(), rows.begin() + static_cast<std::ptrdiff_t>(row * 8),
                    rows.begin() + static_cast<std::ptrdiff_t>(row * 8 + 8));
    }
    for (size_t row = 0; row < shift; row++) {
        copy.push_back(0x16);
        copy.insert(copy.end(), 8, 0x00);  // the shifted lead, now blank trail
    }
    copy.insert(copy.end(), {0x1b, 0x45});  // ESC E cut
    return copy;
}

void assertBytes(const std::vector<uint8_t>& expected, const std::vector<uint8_t>& actual) {
    TEST_ASSERT_EQUAL_size_t(expected.size(), actual.size());
    TEST_ASSERT_EQUAL_HEX8_ARRAY(expected.data(), actual.data(), expected.size());
}

}  // namespace

void test_the_contract_fixture_parses_as_two_copies_of_8_by_283_rows() {
    const auto rows = fixture("contract-tape-12.bin");
    TEST_ASSERT_EQUAL_size_t(8 * 283, rows.size());
    TEST_ASSERT_TRUE_MESSAGE(std::any_of(rows.begin(), rows.end(), [](uint8_t b) { return b != 0; }), "blank raster");

    const auto request = PrintQueryParser::parse(query(), rows.size());

    TEST_ASSERT_TRUE_MESSAGE(request.has_value(), "fixture query refused");
    TEST_ASSERT_EQUAL_INT(static_cast<int>(Printer::Tape), static_cast<int>(request->printer));
    TEST_ASSERT_EQUAL_UINT8(8, request->bytesPerRow);
    TEST_ASSERT_EQUAL_UINT32(283, request->rows);
    TEST_ASSERT_EQUAL_UINT8(2, request->copies);
    TEST_ASSERT_EQUAL_STRING("tape-12", request->media.c_str());
    TEST_ASSERT_EQUAL_UINT8(0, request->tapeType);
}

void test_the_encoder_wraps_the_fixture_rows_in_one_tape_copy() {
    const auto rows = fixture("contract-tape-12.bin");
    auto request = PrintQueryParser::parse(query(), rows.size());
    TEST_ASSERT_TRUE(request.has_value());
    request->raster = rows;

    assertBytes(expectedCopy(rows), DymoEncoder().encodeCopy(*request));
}

void test_the_fixture_posted_to_the_api_reaches_the_tape_printer_twice() {
    const auto rows = fixture("contract-tape-12.bin");
    ApiRig rig;
    BytesBody body(rows);

    TEST_ASSERT_EQUAL_INT(202, rig.api.print(query(), rows.size(), body).status);
    rig.run(3000);

    std::vector<uint8_t> twice = expectedCopy(rows);
    const auto one = twice;
    twice.insert(twice.end(), one.begin(), one.end());
    assertBytes(twice, rig.fake.jobBytes(ApiRig::kTapeOut));
}

void runContractFixtureTests() {
    RUN_TEST(test_the_contract_fixture_parses_as_two_copies_of_8_by_283_rows);
    RUN_TEST(test_the_encoder_wraps_the_fixture_rows_in_one_tape_copy);
    RUN_TEST(test_the_fixture_posted_to_the_api_reaches_the_tape_printer_twice);
}
