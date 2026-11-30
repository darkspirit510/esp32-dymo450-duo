#include <optional>
#include <string>

#include "MemoryUpdateRecordStore.h"
#include "ota/LastUpdate.h"
#include "unity.h"

using ota::LastUpdate;
using ota::UpdateResult;

namespace {

const std::optional<std::string> kNoneInvalid = std::nullopt;

}  // namespace

void test_with_no_update_there_is_nothing_to_report() {
    MemoryUpdateRecordStore records;
    LastUpdate last(records, "ota_0", false, kNoneInvalid);

    TEST_ASSERT_FALSE(last.report().has_value());
}

void test_booting_the_slot_the_update_wrote_is_ok() {
    MemoryUpdateRecordStore records;
    records.stored = ota::UpdateRecord{"150-gdef5678", "ota_1"};
    LastUpdate last(records, "ota_1", false, kNoneInvalid);

    const auto report = last.report();

    TEST_ASSERT_TRUE(report->result == UpdateResult::Ok);
    TEST_ASSERT_EQUAL_STRING("150-gdef5678", report->version.c_str());
}

void test_booting_the_other_slot_after_the_bootloader_dropped_the_new_one_is_a_rollback() {
    MemoryUpdateRecordStore records;
    records.stored = ota::UpdateRecord{"150-gdef5678", "ota_1"};
    LastUpdate last(records, "ota_0", false, std::string("ota_1"));

    const auto report = last.report();

    TEST_ASSERT_TRUE(report->result == UpdateResult::RolledBack);
    TEST_ASSERT_EQUAL_STRING("150-gdef5678", report->version.c_str());
}

void test_a_record_left_over_from_before_a_usb_flash_is_dropped_not_reported() {
    MemoryUpdateRecordStore records;
    records.stored = ota::UpdateRecord{"150-gdef5678", "ota_1"};
    // scripts/flash wrote ota_0 and reset otadata: the target slot was never marked invalid.
    LastUpdate last(records, "ota_0", false, kNoneInvalid);

    TEST_ASSERT_FALSE(last.report().has_value());
    TEST_ASSERT_FALSE(records.stored.has_value());
}

void test_a_new_app_reports_ok_only_once_its_self_test_passed() {
    MemoryUpdateRecordStore records;
    records.stored = ota::UpdateRecord{"150-gdef5678", "ota_1"};
    LastUpdate last(records, "ota_1", true, kNoneInvalid);

    TEST_ASSERT_TRUE(last.pendingVerify());
    TEST_ASSERT_FALSE(last.report().has_value());
    last.confirm();

    TEST_ASSERT_FALSE(last.pendingVerify());
    TEST_ASSERT_TRUE(last.report()->result == UpdateResult::Ok);
}

void test_the_report_stays_across_restarts_until_acknowledged() {
    MemoryUpdateRecordStore records;
    records.stored = ota::UpdateRecord{"150-gdef5678", "ota_1"};
    LastUpdate firstBoot(records, "ota_0", false, std::string("ota_1"));
    LastUpdate secondBoot(records, "ota_0", false, std::string("ota_1"));
    TEST_ASSERT_TRUE(secondBoot.report().has_value());

    secondBoot.ack();

    TEST_ASSERT_FALSE(secondBoot.report().has_value());
    TEST_ASSERT_FALSE(records.stored.has_value());
    TEST_ASSERT_FALSE(LastUpdate(records, "ota_0", false, std::string("ota_1")).report().has_value());
}

void test_an_ack_keeps_the_record_of_an_update_saved_since_boot() {
    MemoryUpdateRecordStore records;
    records.stored = ota::UpdateRecord{"149-g1111111", "ota_1"};
    LastUpdate last(records, "ota_1", false, kNoneInvalid);
    // An update ran meanwhile and is about to restart into ota_0.
    records.stored = ota::UpdateRecord{"150-gdef5678", "ota_0"};

    last.ack();

    TEST_ASSERT_FALSE(last.report().has_value());
    TEST_ASSERT_EQUAL_STRING("150-gdef5678", records.stored->version.c_str());
}

void runLastUpdateTests() {
    RUN_TEST(test_with_no_update_there_is_nothing_to_report);
    RUN_TEST(test_booting_the_slot_the_update_wrote_is_ok);
    RUN_TEST(test_booting_the_other_slot_after_the_bootloader_dropped_the_new_one_is_a_rollback);
    RUN_TEST(test_a_record_left_over_from_before_a_usb_flash_is_dropped_not_reported);
    RUN_TEST(test_a_new_app_reports_ok_only_once_its_self_test_passed);
    RUN_TEST(test_the_report_stays_across_restarts_until_acknowledged);
    RUN_TEST(test_an_ack_keeps_the_record_of_an_update_saved_since_boot);
}
