#include <string>

#include "ota/ReleaseJson.h"
#include "ota/VersionCount.h"
#include "unity.h"

using ota::ReleaseJson;
using ota::VersionCount;

namespace {

/// The shape of GitHub's latest-release reply, shortened: nested objects and arrays with keys of their own.
const std::string kRelease = R"({
  "url": "https://api.example.invalid/releases/1",
  "author": { "login": "someone", "tag_name": "v999" },
  "tag_name": "v150",
  "name": "v150 \"quoted\" \\ name",
  "draft": false,
  "assets": [ { "name": "firmware.bin", "size": 1234567, "tag_name": "v998" }, [1, 2.5e3, null, true] ],
  "body": "## What's changed\n* {not an object} [not an array]"
})";

}  // namespace

void test_the_release_tag_is_read_from_the_top_level_only() {
    const auto tag = ReleaseJson::tagName(kRelease);

    TEST_ASSERT_TRUE(tag.has_value());
    TEST_ASSERT_EQUAL_STRING("v150", tag->c_str());
}

void test_a_reply_without_a_top_level_tag_or_broken_json_has_no_tag() {
    TEST_ASSERT_FALSE(ReleaseJson::tagName(R"({ "assets": [ { "tag_name": "v150" } ] })").has_value());
    TEST_ASSERT_FALSE(ReleaseJson::tagName(R"({ "tag_name": 150 })").has_value());
    TEST_ASSERT_FALSE(ReleaseJson::tagName(R"({ "tag_name": "v150")").has_value());
    TEST_ASSERT_FALSE(ReleaseJson::tagName(R"([ "tag_name", "v150" ])").has_value());
    TEST_ASSERT_FALSE(ReleaseJson::tagName("").has_value());
}

void test_the_version_count_is_the_number_before_the_hash() {
    TEST_ASSERT_EQUAL_UINT32(142, *VersionCount::of("142-gabc1234"));
    TEST_ASSERT_EQUAL_UINT32(142, *VersionCount::of("142-gabc1234-dirty"));
    TEST_ASSERT_EQUAL_UINT32(7, *VersionCount::of("7"));
    TEST_ASSERT_FALSE(VersionCount::of("gabc1234").has_value());
    TEST_ASSERT_FALSE(VersionCount::of("").has_value());
}

void test_a_release_tag_is_v_and_the_count() {
    TEST_ASSERT_EQUAL_UINT32(150, *VersionCount::ofTag("v150"));
    TEST_ASSERT_FALSE(VersionCount::ofTag("150").has_value());
    TEST_ASSERT_FALSE(VersionCount::ofTag("v150-beta").has_value());
    TEST_ASSERT_FALSE(VersionCount::ofTag("v").has_value());
    TEST_ASSERT_FALSE(VersionCount::ofTag("v99999999999").has_value());
}

void runReleaseJsonTests() {
    RUN_TEST(test_the_release_tag_is_read_from_the_top_level_only);
    RUN_TEST(test_a_reply_without_a_top_level_tag_or_broken_json_has_no_tag);
    RUN_TEST(test_the_version_count_is_the_number_before_the_hash);
    RUN_TEST(test_a_release_tag_is_v_and_the_count);
}
