#include <string>

#include "MemoryCalibrationStore.h"
#include "settings/CalibrationTable.h"
#include "unity.h"

using printer::CalibrationOffset;
using settings::CalibrationRefusal;
using settings::CalibrationTable;

namespace {

CalibrationOffset offset(int16_t across, int16_t along) {
    CalibrationOffset result;
    result.across = across;
    result.along = along;
    return result;
}

void assertOffset(CalibrationOffset expected, CalibrationOffset actual) {
    TEST_ASSERT_EQUAL_INT16(expected.across, actual.across);
    TEST_ASSERT_EQUAL_INT16(expected.along, actual.along);
}

void assertRefused(CalibrationRefusal expected, const std::expected<void, CalibrationRefusal>& result) {
    TEST_ASSERT_FALSE_MESSAGE(result.has_value(), "the offset was saved");
    TEST_ASSERT_EQUAL_INT(static_cast<int>(expected), static_cast<int>(result.error()));
}

void test_a_media_never_calibrated_has_no_offset() {
    MemoryCalibrationStore store;
    const CalibrationTable table(store);

    assertOffset(offset(0, 0), table.offsetFor("tape-12"));
    TEST_ASSERT_TRUE(table.all().empty());
}

void test_a_saved_offset_is_used_and_survives_a_restart() {
    MemoryCalibrationStore store;
    CalibrationTable table(store);

    TEST_ASSERT_TRUE(table.set("paper-51x89", offset(-12, 7)).has_value());

    assertOffset(offset(-12, 7), table.offsetFor("paper-51x89"));
    TEST_ASSERT_EQUAL_INT(1, store.saves);
    const CalibrationTable restarted(store);
    assertOffset(offset(-12, 7), restarted.offsetFor("paper-51x89"));
    TEST_ASSERT_EQUAL_size_t(1, restarted.all().size());
}

void test_zero_resets_a_media_and_drops_its_entry() {
    MemoryCalibrationStore store;
    CalibrationTable table(store);
    table.set("tape-12", offset(4, 0));
    table.set("tape-24", offset(-2, 0));

    TEST_ASSERT_TRUE(table.set("tape-12", offset(0, 0)).has_value());

    TEST_ASSERT_EQUAL_size_t(1, table.all().size());
    TEST_ASSERT_EQUAL_size_t(1, store.stored.size());
    assertOffset(offset(0, 0), table.offsetFor("tape-12"));
}

void test_tape_takes_up_to_21_dots_across_and_nothing_along() {
    MemoryCalibrationStore store;
    CalibrationTable table(store);

    TEST_ASSERT_TRUE(table.set("tape-12", offset(21, 0)).has_value());
    TEST_ASSERT_TRUE(table.set("tape-6", offset(-21, 0)).has_value());
    assertRefused(CalibrationRefusal::OutOfRange, table.set("tape-12", offset(22, 0)));
    assertRefused(CalibrationRefusal::OutOfRange, table.set("tape-12", offset(-22, 0)));
    assertRefused(CalibrationRefusal::OutOfRange, table.set("tape-12", offset(0, 1)));

    assertOffset(offset(21, 0), table.offsetFor("tape-12"));
    TEST_ASSERT_EQUAL_INT(2, store.saves);
}

void test_paper_takes_up_to_35_dots_each_way() {
    MemoryCalibrationStore store;
    CalibrationTable table(store);

    TEST_ASSERT_TRUE(table.set("paper-28x89", offset(35, -35)).has_value());
    assertRefused(CalibrationRefusal::OutOfRange, table.set("paper-28x89", offset(36, 0)));
    assertRefused(CalibrationRefusal::OutOfRange, table.set("paper-28x89", offset(0, -36)));

    assertOffset(offset(35, -35), table.offsetFor("paper-28x89"));
}

void test_a_slug_that_is_no_tape_or_paper_slug_is_unknown_media() {
    MemoryCalibrationStore store;
    CalibrationTable table(store);

    assertRefused(CalibrationRefusal::UnknownMedia, table.set("roll-5", offset(1, 0)));
    assertRefused(CalibrationRefusal::UnknownMedia, table.set("tape-", offset(1, 0)));
    assertRefused(CalibrationRefusal::UnknownMedia, table.set("tape-12/x", offset(1, 0)));
    assertRefused(CalibrationRefusal::UnknownMedia, table.set("paper-A4", offset(1, 0)));
    assertRefused(CalibrationRefusal::UnknownMedia, table.set("paper-" + std::string(27, '1'), offset(1, 0)));

    TEST_ASSERT_EQUAL_INT(0, store.saves);
}

void test_a_32_character_slug_is_accepted() {
    MemoryCalibrationStore store;
    CalibrationTable table(store);

    TEST_ASSERT_TRUE(table.set("paper-" + std::string(26, '1'), offset(1, 0)).has_value());
}

void test_loading_skips_stored_entries_that_are_no_longer_valid() {
    MemoryCalibrationStore store;
    store.stored["tape-12"] = offset(3, 0);
    store.stored["tape-9"] = offset(0, 4);
    store.stored["paper-28x89"] = offset(40, 0);
    store.stored["roll-5"] = offset(1, 0);
    store.stored["paper-51x89"] = offset(0, 0);

    const CalibrationTable table(store);

    TEST_ASSERT_EQUAL_size_t(1, table.all().size());
    assertOffset(offset(3, 0), table.offsetFor("tape-12"));
}

}  // namespace

void runCalibrationTableTests() {
    RUN_TEST(test_a_media_never_calibrated_has_no_offset);
    RUN_TEST(test_a_saved_offset_is_used_and_survives_a_restart);
    RUN_TEST(test_zero_resets_a_media_and_drops_its_entry);
    RUN_TEST(test_tape_takes_up_to_21_dots_across_and_nothing_along);
    RUN_TEST(test_paper_takes_up_to_35_dots_each_way);
    RUN_TEST(test_a_slug_that_is_no_tape_or_paper_slug_is_unknown_media);
    RUN_TEST(test_a_32_character_slug_is_accepted);
    RUN_TEST(test_loading_skips_stored_entries_that_are_no_longer_valid);
}
