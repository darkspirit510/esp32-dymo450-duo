#include "ManualClock.h"
#include "ScriptedReleaseSource.h"
#include "ota/OtaError.h"
#include "ota/UpdateCheck.h"
#include "unity.h"

using ota::OtaError;
using ota::UpdateCheck;

namespace {

constexpr int64_t kDayMs = 24LL * 60 * 60 * 1000;

}  // namespace

void test_before_any_check_nothing_is_known() {
    ScriptedReleaseSource github;
    ManualClock clock;
    UpdateCheck check(github, clock, "142-gabc1234");

    const auto info = check.info();

    TEST_ASSERT_FALSE(info.available);
    TEST_ASSERT_FALSE(info.latest.has_value());
    TEST_ASSERT_FALSE(info.checkedAgoS.has_value());
    TEST_ASSERT_FALSE(check.latestTag().has_value());
}

void test_a_newer_release_is_available_and_the_check_ages() {
    ScriptedReleaseSource github;
    github.release("v150");
    ManualClock clock;
    UpdateCheck check(github, clock, "142-gabc1234");

    check.tick();
    clock.advance(3600 * 1000);

    const auto info = check.info();
    TEST_ASSERT_TRUE(info.available);
    TEST_ASSERT_EQUAL_STRING("150", info.latest->c_str());
    TEST_ASSERT_EQUAL_INT64(3600, *info.checkedAgoS);
    TEST_ASSERT_EQUAL_STRING("v150", check.latestTag()->c_str());
}

void test_newer_compares_the_count_as_a_number() {
    ScriptedReleaseSource github;
    github.release("v100");
    ManualClock clock;
    UpdateCheck check(github, clock, "99-gabc1234-dirty");

    TEST_ASSERT_TRUE(check.checkNow()->available);
}

void test_the_same_or_an_older_release_is_shown_but_not_available() {
    ScriptedReleaseSource github;
    ManualClock clock;
    UpdateCheck check(github, clock, "142-gabc1234");

    github.release("v142");
    const auto same = check.checkNow();
    github.release("v141");
    const auto older = check.checkNow();

    TEST_ASSERT_FALSE(same->available);
    TEST_ASSERT_EQUAL_STRING("142", same->latest->c_str());
    TEST_ASSERT_FALSE(older->available);
    TEST_ASSERT_EQUAL_STRING("141", older->latest->c_str());
}

void test_no_published_release_is_no_error_and_no_update() {
    ScriptedReleaseSource github;
    github.release("v150");
    ManualClock clock;
    UpdateCheck check(github, clock, "142-gabc1234");
    check.tick();

    github.none();
    const auto info = check.checkNow();

    TEST_ASSERT_TRUE(info.has_value());
    TEST_ASSERT_FALSE(info->available);
    TEST_ASSERT_FALSE(info->latest.has_value());
    TEST_ASSERT_EQUAL_INT64(0, *info->checkedAgoS);
    TEST_ASSERT_FALSE(check.latestTag().has_value());
}

void test_check_now_reports_an_unreachable_github_and_keeps_the_last_result() {
    ScriptedReleaseSource github;
    github.release("v150");
    ManualClock clock;
    UpdateCheck check(github, clock, "142-gabc1234");
    check.tick();
    clock.advance(5000);

    github.unreachable();
    const auto unreachable = check.checkNow();
    github.reply = ota::ReleaseReply{503, "upstream error"};
    const auto serverError = check.checkNow();
    github.reply = ota::ReleaseReply{200, "<html>"};
    const auto garbage = check.checkNow();

    TEST_ASSERT_TRUE(unreachable.error() == OtaError::NoInternet);
    TEST_ASSERT_TRUE(serverError.error() == OtaError::NoInternet);
    TEST_ASSERT_TRUE(garbage.error() == OtaError::NoInternet);
    TEST_ASSERT_TRUE(check.info().available);
    TEST_ASSERT_EQUAL_INT64(5, *check.info().checkedAgoS);
}

void test_a_release_tag_that_is_not_v_and_a_count_is_no_update() {
    ScriptedReleaseSource github;
    github.release("nightly");
    ManualClock clock;
    UpdateCheck check(github, clock, "142-gabc1234");

    const auto info = check.checkNow();

    TEST_ASSERT_TRUE(info.has_value());
    TEST_ASSERT_FALSE(info->available);
    TEST_ASSERT_FALSE(info->latest.has_value());
}

void test_the_daily_check_runs_once_after_boot_then_every_24_hours() {
    ScriptedReleaseSource github;
    github.release("v150");
    ManualClock clock;
    // Each request takes a moment, as a TLS request does.
    github.during = [&clock] { clock.advance(800); };
    UpdateCheck check(github, clock, "142-gabc1234");

    check.tick();
    clock.advance(kDayMs - 801);
    check.tick();
    TEST_ASSERT_EQUAL_INT(1, github.requests);

    clock.advance(1);
    check.tick();
    TEST_ASSERT_EQUAL_INT(2, github.requests);
}

void test_a_failed_daily_check_is_tried_again_after_an_hour() {
    ScriptedReleaseSource github;
    github.unreachable();
    ManualClock clock;
    UpdateCheck check(github, clock, "142-gabc1234");

    check.tick();
    clock.advance(UpdateCheck::kRetryMs - 1);
    check.tick();
    TEST_ASSERT_EQUAL_INT(1, github.requests);
    TEST_ASSERT_FALSE(check.info().checkedAgoS.has_value());

    github.release("v150");
    clock.advance(1);
    check.tick();
    TEST_ASSERT_EQUAL_INT(2, github.requests);
    TEST_ASSERT_TRUE(check.info().available);
}

void test_check_now_restarts_the_24_hours() {
    ScriptedReleaseSource github;
    github.release("v150");
    ManualClock clock;
    UpdateCheck check(github, clock, "142-gabc1234");
    check.tick();

    clock.advance(kDayMs - 1000);
    (void)check.checkNow();
    clock.advance(1000);
    check.tick();

    TEST_ASSERT_EQUAL_INT(2, github.requests);
}

void runUpdateCheckTests() {
    RUN_TEST(test_before_any_check_nothing_is_known);
    RUN_TEST(test_a_newer_release_is_available_and_the_check_ages);
    RUN_TEST(test_newer_compares_the_count_as_a_number);
    RUN_TEST(test_the_same_or_an_older_release_is_shown_but_not_available);
    RUN_TEST(test_no_published_release_is_no_error_and_no_update);
    RUN_TEST(test_check_now_reports_an_unreachable_github_and_keeps_the_last_result);
    RUN_TEST(test_a_release_tag_that_is_not_v_and_a_count_is_no_update);
    RUN_TEST(test_the_daily_check_runs_once_after_boot_then_every_24_hours);
    RUN_TEST(test_a_failed_daily_check_is_tried_again_after_an_hour);
    RUN_TEST(test_check_now_restarts_the_24_hours);
}
