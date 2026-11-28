#include <cstdint>

#include "network/BootButtonHold.h"
#include "unity.h"

using network::BootButtonHold;

namespace {

/// Samples the button every 50 ms from `fromMs` to `toMs`; true if any sample asked for the reset.
bool hold(BootButtonHold& button, bool pressed, int64_t fromMs, int64_t toMs) {
    bool fired = false;
    for (int64_t now = fromMs; now <= toMs; now += 50) {
        if (button.sample(pressed, now)) {
            fired = true;
        }
    }
    return fired;
}

}  // namespace

void test_holding_boot_for_five_seconds_asks_for_the_wi_fi_reset() {
    BootButtonHold button;
    hold(button, false, 0, 1000);

    TEST_ASSERT_FALSE(hold(button, true, 1050, 6000));
    TEST_ASSERT_TRUE(button.sample(true, 6050));
}

void test_letting_go_early_starts_the_hold_over() {
    BootButtonHold button;
    hold(button, false, 0, 1000);
    hold(button, true, 1050, 5000);
    button.sample(false, 5050);

    TEST_ASSERT_FALSE(hold(button, true, 5100, 10000));
    TEST_ASSERT_TRUE(button.sample(true, 10100));
}

void test_the_reset_is_asked_for_once_per_hold() {
    BootButtonHold button;
    hold(button, false, 0, 100);
    hold(button, true, 150, 5150);

    TEST_ASSERT_FALSE(hold(button, true, 5200, 20000));
}

void test_a_hold_that_began_before_power_up_never_counts_until_released() {
    BootButtonHold button;

    TEST_ASSERT_FALSE(hold(button, true, 0, 20000));
    button.sample(false, 20050);
    TEST_ASSERT_TRUE(hold(button, true, 20100, 25100));
}

void runBootButtonHoldTests() {
    RUN_TEST(test_holding_boot_for_five_seconds_asks_for_the_wi_fi_reset);
    RUN_TEST(test_letting_go_early_starts_the_hold_over);
    RUN_TEST(test_the_reset_is_asked_for_once_per_hold);
    RUN_TEST(test_a_hold_that_began_before_power_up_never_counts_until_released);
}
