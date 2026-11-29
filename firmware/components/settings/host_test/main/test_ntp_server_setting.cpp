#include <optional>
#include <string>

#include "MemoryNtpServerStore.h"
#include "RecordingNtpServerListener.h"
#include "settings/NtpServerSetting.h"
#include "unity.h"

using settings::NtpServerSetting;

void test_the_ntp_server_is_automatic_until_one_is_saved() {
    MemoryNtpServerStore store;
    NtpServerSetting ntp(store);

    TEST_ASSERT_EQUAL_STRING("", ntp.configured().c_str());
}

void test_the_stored_ntp_server_is_loaded_at_start() {
    MemoryNtpServerStore store;
    store.stored = "time.example.com";
    NtpServerSetting ntp(store);

    TEST_ASSERT_EQUAL_STRING("time.example.com", ntp.configured().c_str());
}

void test_a_stored_ntp_server_that_is_no_hostname_or_ip_counts_as_automatic() {
    MemoryNtpServerStore store;
    store.stored = "not a server";
    NtpServerSetting ntp(store);

    TEST_ASSERT_EQUAL_STRING("", ntp.configured().c_str());
}

void test_a_valid_ntp_server_is_saved_and_sntp_is_told() {
    MemoryNtpServerStore store;
    RecordingNtpServerListener listener;
    NtpServerSetting ntp(store);
    ntp.setListener(&listener);

    TEST_ASSERT_TRUE(ntp.set("192.0.2.123"));

    TEST_ASSERT_EQUAL_STRING("192.0.2.123", ntp.configured().c_str());
    TEST_ASSERT_EQUAL_STRING("192.0.2.123", store.stored->c_str());
    TEST_ASSERT_EQUAL_size_t(1, listener.changes.size());
    TEST_ASSERT_EQUAL_STRING("192.0.2.123", listener.changes[0].c_str());
}

void test_an_empty_ntp_server_goes_back_to_automatic() {
    MemoryNtpServerStore store;
    store.stored = "time.example.com";
    RecordingNtpServerListener listener;
    NtpServerSetting ntp(store);
    ntp.setListener(&listener);

    TEST_ASSERT_TRUE(ntp.set(""));

    TEST_ASSERT_EQUAL_STRING("", ntp.configured().c_str());
    TEST_ASSERT_EQUAL_STRING("", store.stored->c_str());
    TEST_ASSERT_EQUAL_size_t(1, listener.changes.size());
}

void test_an_invalid_ntp_server_is_refused_and_nothing_changes() {
    MemoryNtpServerStore store;
    RecordingNtpServerListener listener;
    NtpServerSetting ntp(store);
    ntp.setListener(&listener);

    TEST_ASSERT_FALSE(ntp.set("pool ntp org"));

    TEST_ASSERT_EQUAL_STRING("", ntp.configured().c_str());
    TEST_ASSERT_EQUAL_INT(0, store.saves);
    TEST_ASSERT_EQUAL_size_t(0, listener.changes.size());
}

void test_an_ntp_server_is_a_hostname_or_an_ipv4_address() {
    TEST_ASSERT_TRUE(NtpServerSetting::isValid(""));
    TEST_ASSERT_TRUE(NtpServerSetting::isValid("pool.ntp.org"));
    TEST_ASSERT_TRUE(NtpServerSetting::isValid("Time-A.Example.COM"));
    TEST_ASSERT_TRUE(NtpServerSetting::isValid("router"));
    TEST_ASSERT_TRUE(NtpServerSetting::isValid("0.de.pool.ntp.org"));
    TEST_ASSERT_TRUE(NtpServerSetting::isValid("192.0.2.1"));
    TEST_ASSERT_TRUE(NtpServerSetting::isValid(std::string(63, 'a') + ".example"));

    TEST_ASSERT_FALSE(NtpServerSetting::isValid(" pool.ntp.org"));
    TEST_ASSERT_FALSE(NtpServerSetting::isValid("pool_ntp.org"));
    TEST_ASSERT_FALSE(NtpServerSetting::isValid("-pool.ntp.org"));
    TEST_ASSERT_FALSE(NtpServerSetting::isValid("pool-.ntp.org"));
    TEST_ASSERT_FALSE(NtpServerSetting::isValid("pool..ntp.org"));
    TEST_ASSERT_FALSE(NtpServerSetting::isValid(".pool.ntp.org"));
    TEST_ASSERT_FALSE(NtpServerSetting::isValid("pool.ntp.org."));
    TEST_ASSERT_FALSE(NtpServerSetting::isValid(std::string(64, 'a') + ".example"));
    const std::string label(63, 'a');
    TEST_ASSERT_TRUE(NtpServerSetting::isValid(label + "." + label + "." + label + "." + std::string(61, 'a')));
    TEST_ASSERT_FALSE(NtpServerSetting::isValid(label + "." + label + "." + label + "." + std::string(62, 'a')));
    // All-numeric names must be a whole dotted quad.
    TEST_ASSERT_FALSE(NtpServerSetting::isValid("192.0.2"));
    TEST_ASSERT_FALSE(NtpServerSetting::isValid("192.0.2.256"));
    TEST_ASSERT_FALSE(NtpServerSetting::isValid("192.0.2.1.5"));
    TEST_ASSERT_FALSE(NtpServerSetting::isValid("192.0.2.0001"));
    TEST_ASSERT_FALSE(NtpServerSetting::isValid("http://pool.ntp.org"));
    TEST_ASSERT_FALSE(NtpServerSetting::isValid("pool.ntp.org:123"));
}

void test_the_server_in_use_is_the_settings_one_else_dhcp_else_pool_ntp_org() {
    MemoryNtpServerStore store;
    NtpServerSetting ntp(store);

    TEST_ASSERT_EQUAL_STRING("pool.ntp.org", ntp.serverInUse(std::nullopt).c_str());
    TEST_ASSERT_EQUAL_STRING("192.0.2.1", ntp.serverInUse("192.0.2.1").c_str());

    ntp.set("time.example.com");

    TEST_ASSERT_EQUAL_STRING("time.example.com", ntp.serverInUse("192.0.2.1").c_str());
}

void runNtpServerSettingTests() {
    RUN_TEST(test_the_ntp_server_is_automatic_until_one_is_saved);
    RUN_TEST(test_the_stored_ntp_server_is_loaded_at_start);
    RUN_TEST(test_a_stored_ntp_server_that_is_no_hostname_or_ip_counts_as_automatic);
    RUN_TEST(test_a_valid_ntp_server_is_saved_and_sntp_is_told);
    RUN_TEST(test_an_empty_ntp_server_goes_back_to_automatic);
    RUN_TEST(test_an_invalid_ntp_server_is_refused_and_nothing_changes);
    RUN_TEST(test_an_ntp_server_is_a_hostname_or_an_ipv4_address);
    RUN_TEST(test_the_server_in_use_is_the_settings_one_else_dhcp_else_pool_ntp_org);
}
