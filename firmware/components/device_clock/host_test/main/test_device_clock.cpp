#include <cstdint>

#include "ManualClock.h"
#include "device_clock/DeviceClock.h"
#include "unity.h"

using device_clock::DeviceClock;
using device_clock::TimeSource;

namespace {

constexpr int64_t kBrowserEpochMs = 1795000000000;
constexpr int64_t kNtpEpochMs = 1795000500000;

}  // namespace

void test_with_no_time_source_there_is_no_wall_time() {
    ManualClock uptime;
    DeviceClock clock(uptime);

    TEST_ASSERT_TRUE(clock.source() == TimeSource::None);
    TEST_ASSERT_FALSE(clock.wallMs(uptime.nowMs()).has_value());
    TEST_ASSERT_FALSE(clock.msSinceNtpSync().has_value());
}

void test_the_browser_time_sets_the_offset_and_the_clock_runs_on_from_uptime() {
    ManualClock uptime;
    DeviceClock clock(uptime);

    clock.browserTime(kBrowserEpochMs);
    uptime.advance(2500);

    TEST_ASSERT_TRUE(clock.source() == TimeSource::Browser);
    TEST_ASSERT_EQUAL_INT64(kBrowserEpochMs + 2500, *clock.wallMs(uptime.nowMs()));
}

void test_an_uptime_from_before_the_first_source_gets_its_wall_time_retroactively() {
    ManualClock uptime;
    DeviceClock clock(uptime);
    const int64_t loggedAt = uptime.nowMs();
    uptime.advance(60000);

    clock.browserTime(kBrowserEpochMs);

    TEST_ASSERT_EQUAL_INT64(kBrowserEpochMs - 60000, *clock.wallMs(loggedAt));
}

void test_each_browser_value_moves_the_clock_in_arrival_order() {
    ManualClock uptime;
    DeviceClock clock(uptime);

    clock.browserTime(kBrowserEpochMs);
    uptime.advance(1000);
    clock.browserTime(kBrowserEpochMs - 5000);

    TEST_ASSERT_EQUAL_INT64(kBrowserEpochMs - 5000, *clock.wallMs(uptime.nowMs()));
}

void test_ntp_overrides_the_browser_and_browser_time_is_ignored_for_the_rest_of_the_boot() {
    ManualClock uptime;
    DeviceClock clock(uptime);
    clock.browserTime(kBrowserEpochMs);

    clock.ntpTime(kNtpEpochMs);
    uptime.advance(1000);
    clock.browserTime(kBrowserEpochMs);

    TEST_ASSERT_TRUE(clock.source() == TimeSource::Ntp);
    TEST_ASSERT_EQUAL_INT64(kNtpEpochMs + 1000, *clock.wallMs(uptime.nowMs()));
}

void test_each_ntp_resync_moves_the_clock_and_restarts_the_time_since_the_last_sync() {
    ManualClock uptime;
    DeviceClock clock(uptime);
    clock.ntpTime(kNtpEpochMs);
    uptime.advance(3600000);

    TEST_ASSERT_EQUAL_INT64(3600000, *clock.msSinceNtpSync());

    clock.ntpTime(kNtpEpochMs + 3600000 + 20);
    uptime.advance(120000);

    TEST_ASSERT_EQUAL_INT64(120000, *clock.msSinceNtpSync());
    TEST_ASSERT_EQUAL_INT64(kNtpEpochMs + 3720020, *clock.wallMs(uptime.nowMs()));
}

void test_browser_time_alone_never_counts_as_an_ntp_sync() {
    ManualClock uptime;
    DeviceClock clock(uptime);

    clock.browserTime(kBrowserEpochMs);

    TEST_ASSERT_FALSE(clock.msSinceNtpSync().has_value());
}

void runDeviceClockTests() {
    RUN_TEST(test_with_no_time_source_there_is_no_wall_time);
    RUN_TEST(test_the_browser_time_sets_the_offset_and_the_clock_runs_on_from_uptime);
    RUN_TEST(test_an_uptime_from_before_the_first_source_gets_its_wall_time_retroactively);
    RUN_TEST(test_each_browser_value_moves_the_clock_in_arrival_order);
    RUN_TEST(test_ntp_overrides_the_browser_and_browser_time_is_ignored_for_the_rest_of_the_boot);
    RUN_TEST(test_each_ntp_resync_moves_the_clock_and_restarts_the_time_since_the_last_sync);
    RUN_TEST(test_browser_time_alone_never_counts_as_an_ntp_sync);
}
