#include <cstdint>
#include <vector>

#include "settings/CalibrationBlob.h"
#include "unity.h"

using printer::CalibrationOffset;
using settings::CalibrationBlob;
using settings::CalibrationOffsets;

namespace {

void test_offsets_come_back_from_their_blob() {
    CalibrationOffsets offsets;
    offsets["tape-12"] = CalibrationOffset{-21, 0};
    offsets["paper-51x89"] = CalibrationOffset{35, -7};

    const auto decoded = CalibrationBlob::decode(CalibrationBlob::encode(offsets));

    TEST_ASSERT_EQUAL_size_t(2, decoded.size());
    TEST_ASSERT_TRUE(decoded.at("tape-12") == (CalibrationOffset{-21, 0}));
    TEST_ASSERT_TRUE(decoded.at("paper-51x89") == (CalibrationOffset{35, -7}));
}

void test_the_blob_is_a_version_then_length_prefixed_entries() {
    CalibrationOffsets offsets;
    offsets["tape-6"] = CalibrationOffset{-2, 0};

    const std::vector<uint8_t> expected = {0x01, 0x06, 't', 'a', 'p', 'e', '-', '6', 0xfe, 0x00};
    const auto blob = CalibrationBlob::encode(offsets);

    TEST_ASSERT_EQUAL_size_t(expected.size(), blob.size());
    TEST_ASSERT_EQUAL_HEX8_ARRAY(expected.data(), blob.data(), expected.size());
}

void test_an_empty_damaged_or_unknown_blob_reads_as_nothing_stored() {
    TEST_ASSERT_TRUE(CalibrationBlob::decode({}).empty());
    TEST_ASSERT_TRUE(CalibrationBlob::decode(std::vector<uint8_t>{0x02, 0x01, 'x', 0x00, 0x00}).empty());
    TEST_ASSERT_TRUE(CalibrationBlob::decode(std::vector<uint8_t>{0x01, 0x06, 't', 'a', 'p', 'e', '-', '6', 0xfe}).empty());
    TEST_ASSERT_TRUE(CalibrationBlob::decode(std::vector<uint8_t>{0x01, 0x09, 't', 'a'}).empty());
}

}  // namespace

void runCalibrationBlobTests() {
    RUN_TEST(test_offsets_come_back_from_their_blob);
    RUN_TEST(test_the_blob_is_a_version_then_length_prefixed_entries);
    RUN_TEST(test_an_empty_damaged_or_unknown_blob_reads_as_nothing_stored);
}
