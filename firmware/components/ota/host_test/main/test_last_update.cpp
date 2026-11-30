#include "MemoryUpdateRecordStore.h"
#include "ota/LastUpdate.h"
#include "unity.h"

using ota::LastUpdate;
using ota::UpdateResult;

void test_with_no_update_there_is_nothing_to_report() {
    MemoryUpdateRecordStore records;
    LastUpdate last(records, "ota_0", false);

    TEST_ASSERT_FALSE(last.report().has_value());
}

void test_booting_the_slot_the_update_wrote_is_ok() {
    MemoryUpdateRecordStore records;
    records.stored = ota::UpdateRecord{"150-gdef5678", "ota_1"};
    LastUpdate last(records, "ota_1", false);

    const auto report = last.report();

    TEST_ASSERT_TRUE(report->result == UpdateResult::Ok);
    TEST_ASSERT_EQUAL_STRING("150-gdef5678", report->version.c_str());
}

void test_booting_the_other_slot_means_the_update_was_rolled_back() {
    MemoryUpdateRecordStore records;
    records.stored = ota::UpdateRecord{"150-gdef5678", "ota_1"};
    LastUpdate last(records, "ota_0", false);

    const auto report = last.report();

    TEST_ASSERT_TRUE(report->result == UpdateResult::RolledBack);
    TEST_ASSERT_EQUAL_STRING("150-gdef5678", report->version.c_str());
}

void test_a_new_app_reports_ok_only_once_its_self_test_passed() {
    MemoryUpdateRecordStore records;
    records.stored = ota::UpdateRecord{"150-gdef5678", "ota_1"};
    LastUpdate last(records, "ota_1", true);

    TEST_ASSERT_FALSE(last.report().has_value());
    last.confirm();

    TEST_ASSERT_TRUE(last.report()->result == UpdateResult::Ok);
}

void test_the_report_stays_across_restarts_until_acknowledged() {
    MemoryUpdateRecordStore records;
    records.stored = ota::UpdateRecord{"150-gdef5678", "ota_1"};
    LastUpdate firstBoot(records, "ota_0", false);
    LastUpdate secondBoot(records, "ota_0", false);
    TEST_ASSERT_TRUE(secondBoot.report().has_value());

    secondBoot.ack();

    TEST_ASSERT_FALSE(secondBoot.report().has_value());
    TEST_ASSERT_FALSE(records.stored.has_value());
    TEST_ASSERT_FALSE(LastUpdate(records, "ota_0", false).report().has_value());
}

void runLastUpdateTests() {
    RUN_TEST(test_with_no_update_there_is_nothing_to_report);
    RUN_TEST(test_booting_the_slot_the_update_wrote_is_ok);
    RUN_TEST(test_booting_the_other_slot_means_the_update_was_rolled_back);
    RUN_TEST(test_a_new_app_reports_ok_only_once_its_self_test_passed);
    RUN_TEST(test_the_report_stays_across_restarts_until_acknowledged);
}
