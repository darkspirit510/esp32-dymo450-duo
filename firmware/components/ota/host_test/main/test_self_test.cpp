#include "ManualClock.h"
#include "ota/SelfTest.h"
#include "unity.h"

using ota::SelfTest;
using ota::SelfTestChecks;
using ota::SelfTestVerdict;

namespace {

constexpr SelfTestChecks kAllUp{true, true, true};
constexpr SelfTestChecks kNoIp{true, true, false};

}  // namespace

void test_the_new_app_passes_once_httpd_usb_host_and_the_station_ip_are_up() {
    ManualClock clock;
    SelfTest test(clock);

    TEST_ASSERT_TRUE(test.check(kAllUp) == SelfTestVerdict::Passed);
}

void test_it_waits_for_the_station_ip_up_to_60_seconds() {
    ManualClock clock;
    SelfTest test(clock);

    TEST_ASSERT_TRUE(test.check(kNoIp) == SelfTestVerdict::Pending);
    clock.advance(59900);
    TEST_ASSERT_TRUE(test.check(kNoIp) == SelfTestVerdict::Pending);
    TEST_ASSERT_TRUE(test.check(kAllUp) == SelfTestVerdict::Passed);
}

void test_without_an_ip_after_60_seconds_it_fails() {
    ManualClock clock;
    SelfTest test(clock);

    clock.advance(SelfTest::kWindowMs);

    TEST_ASSERT_TRUE(test.check(kNoIp) == SelfTestVerdict::Failed);
}

void test_an_http_server_or_usb_host_that_never_came_up_fails_at_the_deadline() {
    ManualClock clock;
    SelfTest test(clock);

    TEST_ASSERT_TRUE(test.check(SelfTestChecks{false, true, true}) == SelfTestVerdict::Pending);
    clock.advance(SelfTest::kWindowMs);

    TEST_ASSERT_TRUE(test.check(SelfTestChecks{false, true, true}) == SelfTestVerdict::Failed);
    TEST_ASSERT_TRUE(test.check(SelfTestChecks{true, false, true}) == SelfTestVerdict::Failed);
}

void runSelfTestTests() {
    RUN_TEST(test_the_new_app_passes_once_httpd_usb_host_and_the_station_ip_are_up);
    RUN_TEST(test_it_waits_for_the_station_ip_up_to_60_seconds);
    RUN_TEST(test_without_an_ip_after_60_seconds_it_fails);
    RUN_TEST(test_an_http_server_or_usb_host_that_never_came_up_fails_at_the_deadline);
}
