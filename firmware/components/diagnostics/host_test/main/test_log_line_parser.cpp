#include <string>

#include "diagnostics/LogLineParser.h"
#include "unity.h"

using diagnostics::LogLevel;
using diagnostics::LogLineParser;

void test_an_esp_log_line_splits_into_level_tag_and_message() {
    const auto line = LogLineParser::parse("I (1234) wifi: connected to \"ExampleWifi\"\n");

    TEST_ASSERT_TRUE(line.level == LogLevel::Info);
    TEST_ASSERT_EQUAL_STRING("wifi", std::string(line.tag).c_str());
    TEST_ASSERT_EQUAL_STRING("connected to \"ExampleWifi\"", std::string(line.msg).c_str());
}

void test_every_esp_log_level_letter_is_read() {
    TEST_ASSERT_TRUE(LogLineParser::parse("E (1) a: x").level == LogLevel::Error);
    TEST_ASSERT_TRUE(LogLineParser::parse("W (1) a: x").level == LogLevel::Warn);
    TEST_ASSERT_TRUE(LogLineParser::parse("I (1) a: x").level == LogLevel::Info);
    TEST_ASSERT_TRUE(LogLineParser::parse("D (1) a: x").level == LogLevel::Debug);
    TEST_ASSERT_TRUE(LogLineParser::parse("V (1) a: x").level == LogLevel::Verbose);
}

void test_colour_codes_and_a_wall_clock_timestamp_are_stripped() {
    const auto line = LogLineParser::parse("\033[0;31mE (12:34:56.789) http: httpd_start failed\033[0m\r\n");

    TEST_ASSERT_TRUE(line.level == LogLevel::Error);
    TEST_ASSERT_EQUAL_STRING("http", std::string(line.tag).c_str());
    TEST_ASSERT_EQUAL_STRING("httpd_start failed", std::string(line.msg).c_str());
}

void test_a_message_with_colons_keeps_them() {
    const auto line = LogLineParser::parse("W (5) api: body: broke off: at 12");

    TEST_ASSERT_EQUAL_STRING("api", std::string(line.tag).c_str());
    TEST_ASSERT_EQUAL_STRING("body: broke off: at 12", std::string(line.msg).c_str());
}

void test_the_wifi_driver_tag_ends_at_its_colon_with_no_space() {
    // The Wi-Fi blob logs `wifi:message`, with no space after the tag.
    const auto line = LogLineParser::parse("I (82) wifi:wifi driver task: 3fced904, prio:23");

    TEST_ASSERT_EQUAL_STRING("wifi", std::string(line.tag).c_str());
    TEST_ASSERT_EQUAL_STRING("wifi driver task: 3fced904, prio:23", std::string(line.msg).c_str());
}

void test_a_line_in_no_esp_log_shape_is_kept_whole_at_info_without_a_tag() {
    const auto line = LogLineParser::parse("some raw printf output\n");

    TEST_ASSERT_TRUE(line.level == LogLevel::Info);
    TEST_ASSERT_EQUAL_STRING("", std::string(line.tag).c_str());
    TEST_ASSERT_EQUAL_STRING("some raw printf output", std::string(line.msg).c_str());
}

void runLogLineParserTests() {
    RUN_TEST(test_an_esp_log_line_splits_into_level_tag_and_message);
    RUN_TEST(test_every_esp_log_level_letter_is_read);
    RUN_TEST(test_colour_codes_and_a_wall_clock_timestamp_are_stripped);
    RUN_TEST(test_a_message_with_colons_keeps_them);
    RUN_TEST(test_the_wifi_driver_tag_ends_at_its_colon_with_no_space);
    RUN_TEST(test_a_line_in_no_esp_log_shape_is_kept_whole_at_info_without_a_tag);
}
