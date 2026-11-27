#include "printer/JobIdGenerator.h"
#include "unity.h"

using printer::JobIdGenerator;

namespace {

void test_ids_are_the_boot_id_and_a_counter_from_one() {
    JobIdGenerator ids("b7f2");

    TEST_ASSERT_EQUAL_STRING("b7f2-1", ids.next().c_str());
    TEST_ASSERT_EQUAL_STRING("b7f2-2", ids.next().c_str());
    TEST_ASSERT_EQUAL_STRING("b7f2-3", ids.next().c_str());
}

void test_boot_id_is_four_lowercase_hex_digits() {
    TEST_ASSERT_EQUAL_STRING("b7f2", JobIdGenerator::bootIdFrom(0x1234b7f2).c_str());
    TEST_ASSERT_EQUAL_STRING("000a", JobIdGenerator::bootIdFrom(0x0000000a).c_str());
}

}  // namespace

void runJobIdGeneratorTests() {
    RUN_TEST(test_ids_are_the_boot_id_and_a_counter_from_one);
    RUN_TEST(test_boot_id_is_four_lowercase_hex_digits);
}
