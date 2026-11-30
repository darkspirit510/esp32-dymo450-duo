#include <cstdint>
#include <fstream>
#include <iterator>
#include <string>
#include <vector>

#include "http/PrintQueryParser.h"
#include "printer/DymoEncoder.h"
#include "unity.h"

using http::PrintQueryParser;
using printer::DymoEncoder;

/*
 * The approval goldens: each golden Design was printed on the real 450 Duo, checked by eye, and its
 * `GET /api/print/last.bin` committed as `approved-<media>.bin`. The browser suite writes the rows and query
 * the browser sends for the same Design (`golden-<media>.bin` / `.query`). Fed through the parser and the
 * encoder, they must reproduce the approved bytes exactly, so any change to the renderer, the fonts or the
 * encoder fails here until someone prints, checks and re-approves the bytes.
 */

namespace {

std::vector<uint8_t> fixture(const std::string& name) {
    std::ifstream file(std::string(FIXTURE_DIR) + "/" + name, std::ios::binary);
    TEST_ASSERT_TRUE_MESSAGE(file.good(), name.c_str());
    return {std::istreambuf_iterator<char>(file), std::istreambuf_iterator<char>()};
}

void assertReproducesTheApprovedCopy(const std::string& media) {
    const auto rows = fixture("golden-" + media + ".bin");
    const auto queryBytes = fixture("golden-" + media + ".query");
    const std::string query(queryBytes.begin(), queryBytes.end());
    auto request = PrintQueryParser::parse(query, rows.size());
    TEST_ASSERT_TRUE_MESSAGE(request.has_value(), "golden query refused");
    request->raster = rows;

    const auto expected = fixture("approved-" + media + ".bin");
    const auto actual = DymoEncoder().encodeCopy(*request);

    TEST_ASSERT_EQUAL_size_t(expected.size(), actual.size());
    TEST_ASSERT_EQUAL_HEX8_ARRAY(expected.data(), actual.data(), expected.size());
}

}  // namespace

void test_the_golden_tape_design_reproduces_the_approved_bytes() {
    assertReproducesTheApprovedCopy("tape-12");
}

void test_the_golden_label_design_reproduces_the_approved_bytes() {
    assertReproducesTheApprovedCopy("paper-51x89");
}

void runApprovalGoldenTests() {
    RUN_TEST(test_the_golden_tape_design_reproduces_the_approved_bytes);
    RUN_TEST(test_the_golden_label_design_reproduces_the_approved_bytes);
}
