#include <string>

#include "MemoryHostnameStore.h"
#include "RecordingHostnameListener.h"
#include "settings/HostnameSetting.h"
#include "unity.h"

using settings::HostnameSetting;

void test_the_hostname_is_dymo_until_one_is_saved() {
    MemoryHostnameStore store;
    HostnameSetting hostname(store);

    TEST_ASSERT_EQUAL_STRING("dymo", hostname.current().c_str());
}

void test_the_stored_hostname_is_loaded_at_start() {
    MemoryHostnameStore store;
    store.stored = "shelf-printer";
    HostnameSetting hostname(store);

    TEST_ASSERT_EQUAL_STRING("shelf-printer", hostname.current().c_str());
}

void test_a_stored_hostname_that_is_no_dns_label_falls_back_to_dymo() {
    MemoryHostnameStore store;
    store.stored = "Not A Label";
    HostnameSetting hostname(store);

    TEST_ASSERT_EQUAL_STRING("dymo", hostname.current().c_str());
}

void test_a_valid_hostname_is_saved_and_announced() {
    MemoryHostnameStore store;
    RecordingHostnameListener listener;
    HostnameSetting hostname(store);
    hostname.setListener(&listener);

    TEST_ASSERT_TRUE(hostname.set("label-2"));

    TEST_ASSERT_EQUAL_STRING("label-2", hostname.current().c_str());
    TEST_ASSERT_EQUAL_STRING("label-2", store.stored->c_str());
    TEST_ASSERT_EQUAL_size_t(1, listener.announced.size());
    TEST_ASSERT_EQUAL_STRING("label-2", listener.announced[0].c_str());
}

void test_an_invalid_hostname_is_refused_and_nothing_changes() {
    MemoryHostnameStore store;
    RecordingHostnameListener listener;
    HostnameSetting hostname(store);
    hostname.setListener(&listener);

    TEST_ASSERT_FALSE(hostname.set("-dymo"));

    TEST_ASSERT_EQUAL_STRING("dymo", hostname.current().c_str());
    TEST_ASSERT_EQUAL_INT(0, store.saves);
    TEST_ASSERT_EQUAL_size_t(0, listener.announced.size());
}

void test_a_dns_label_is_lowercase_letters_digits_and_inner_hyphens_up_to_63() {
    TEST_ASSERT_TRUE(HostnameSetting::isValid("dymo"));
    TEST_ASSERT_TRUE(HostnameSetting::isValid("a"));
    TEST_ASSERT_TRUE(HostnameSetting::isValid("0-9"));
    TEST_ASSERT_TRUE(HostnameSetting::isValid(std::string(63, 'a')));

    TEST_ASSERT_FALSE(HostnameSetting::isValid(""));
    TEST_ASSERT_FALSE(HostnameSetting::isValid(std::string(64, 'a')));
    TEST_ASSERT_FALSE(HostnameSetting::isValid("-dymo"));
    TEST_ASSERT_FALSE(HostnameSetting::isValid("dymo-"));
    TEST_ASSERT_FALSE(HostnameSetting::isValid("Dymo"));
    TEST_ASSERT_FALSE(HostnameSetting::isValid("dymo.local"));
    TEST_ASSERT_FALSE(HostnameSetting::isValid("dymo_1"));
    TEST_ASSERT_FALSE(HostnameSetting::isValid("dym\xc3\xb6"));
}

void runHostnameSettingTests() {
    RUN_TEST(test_the_hostname_is_dymo_until_one_is_saved);
    RUN_TEST(test_the_stored_hostname_is_loaded_at_start);
    RUN_TEST(test_a_stored_hostname_that_is_no_dns_label_falls_back_to_dymo);
    RUN_TEST(test_a_valid_hostname_is_saved_and_announced);
    RUN_TEST(test_an_invalid_hostname_is_refused_and_nothing_changes);
    RUN_TEST(test_a_dns_label_is_lowercase_letters_digits_and_inner_hyphens_up_to_63);
}
