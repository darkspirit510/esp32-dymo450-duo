#include <cstdint>
#include <cstdlib>
#include <string_view>

#include "assets/AssetResponder.h"
#include "unity.h"

namespace {

const uint8_t kIndexBody[] = {0x1f, 0x8b, 0x01};
const uint8_t kScriptBody[] = {0x1f, 0x8b, 0x02};

const assets::Asset kTable[] = {
    {"/assets/index-abc123.js", "text/javascript", "gzip", "\"js-etag\"", true, {kScriptBody, sizeof(kScriptBody)}},
    {"/index.html", "text/html; charset=utf-8", "gzip", "\"html-etag\"", false, {kIndexBody, sizeof(kIndexBody)}},
};

const assets::AssetResponder kResponder{kTable};

void assertBody(const uint8_t* expected, size_t size, const assets::AssetResponse& response) {
    TEST_ASSERT_EQUAL_size_t(size, response.body.size());
    TEST_ASSERT_EQUAL_HEX8_ARRAY(expected, response.body.data(), size);
}

void assertText(std::string_view expected, std::string_view actual) {
    TEST_ASSERT_EQUAL_STRING_LEN(expected.data(), actual.data(), expected.size());
    TEST_ASSERT_EQUAL_size_t(expected.size(), actual.size());
}

}  // namespace

void test_root_serves_index_html_revalidated_by_etag() {
    const auto response = kResponder.respond("/", "");

    TEST_ASSERT_EQUAL_INT(200, response.status);
    assertText("text/html; charset=utf-8", response.contentType);
    assertText("gzip", response.contentEncoding);
    assertText("no-cache", response.cacheControl);
    assertText("\"html-etag\"", response.etag);
    assertBody(kIndexBody, sizeof(kIndexBody), response);
}

void test_index_html_is_also_served_by_name() {
    TEST_ASSERT_EQUAL_INT(200, kResponder.respond("/index.html", "").status);
}

void test_matching_etag_on_index_returns_304_without_body() {
    const auto response = kResponder.respond("/", "\"html-etag\"");

    TEST_ASSERT_EQUAL_INT(304, response.status);
    assertText("\"html-etag\"", response.etag);
    TEST_ASSERT_EQUAL_size_t(0, response.body.size());
}

void test_etag_among_several_in_if_none_match_returns_304() {
    TEST_ASSERT_EQUAL_INT(304, kResponder.respond("/", "\"old\", \"html-etag\"").status);
}

void test_weak_etag_matches_too() {
    TEST_ASSERT_EQUAL_INT(304, kResponder.respond("/", "W/\"html-etag\"").status);
}

void test_stale_etag_returns_the_new_index() {
    TEST_ASSERT_EQUAL_INT(200, kResponder.respond("/", "\"old\"").status);
}

void test_hashed_asset_is_cached_for_a_year() {
    const auto response = kResponder.respond("/assets/index-abc123.js", "");

    TEST_ASSERT_EQUAL_INT(200, response.status);
    assertText("text/javascript", response.contentType);
    assertText("public, max-age=31536000, immutable", response.cacheControl);
    assertBody(kScriptBody, sizeof(kScriptBody), response);
}

void test_query_string_is_ignored() {
    TEST_ASSERT_EQUAL_INT(200, kResponder.respond("/?from=bookmark", "").status);
}

void test_unknown_path_is_404() {
    const auto response = kResponder.respond("/assets/missing-000.js", "");

    TEST_ASSERT_EQUAL_INT(404, response.status);
    TEST_ASSERT_EQUAL_size_t(0, response.body.size());
}

extern "C" void app_main(void) {
    UNITY_BEGIN();
    RUN_TEST(test_root_serves_index_html_revalidated_by_etag);
    RUN_TEST(test_index_html_is_also_served_by_name);
    RUN_TEST(test_matching_etag_on_index_returns_304_without_body);
    RUN_TEST(test_etag_among_several_in_if_none_match_returns_304);
    RUN_TEST(test_weak_etag_matches_too);
    RUN_TEST(test_stale_etag_returns_the_new_index);
    RUN_TEST(test_hashed_asset_is_cached_for_a_year);
    RUN_TEST(test_query_string_is_ignored);
    RUN_TEST(test_unknown_path_is_404);
    std::exit(UNITY_END());
}
