#include "network/ReconnectBackoff.h"
#include "unity.h"

using network::ReconnectBackoff;

void test_retries_wait_one_second_then_double_up_to_a_minute() {
    ReconnectBackoff backoff;

    TEST_ASSERT_EQUAL_UINT32(1000, backoff.nextDelayMs());
    TEST_ASSERT_EQUAL_UINT32(2000, backoff.nextDelayMs());
    TEST_ASSERT_EQUAL_UINT32(4000, backoff.nextDelayMs());
    TEST_ASSERT_EQUAL_UINT32(8000, backoff.nextDelayMs());
    TEST_ASSERT_EQUAL_UINT32(16000, backoff.nextDelayMs());
    TEST_ASSERT_EQUAL_UINT32(32000, backoff.nextDelayMs());
    TEST_ASSERT_EQUAL_UINT32(60000, backoff.nextDelayMs());
    TEST_ASSERT_EQUAL_UINT32(60000, backoff.nextDelayMs());
}

void test_retries_never_give_up() {
    ReconnectBackoff backoff;

    for (int attempt = 0; attempt < 10000; attempt++) {
        backoff.nextDelayMs();
    }

    TEST_ASSERT_EQUAL_UINT32(60000, backoff.nextDelayMs());
}

void test_a_connection_starts_the_back_off_over() {
    ReconnectBackoff backoff;
    backoff.nextDelayMs();
    backoff.nextDelayMs();

    backoff.reset();

    TEST_ASSERT_EQUAL_UINT32(1000, backoff.nextDelayMs());
}

void runReconnectBackoffTests() {
    RUN_TEST(test_retries_wait_one_second_then_double_up_to_a_minute);
    RUN_TEST(test_retries_never_give_up);
    RUN_TEST(test_a_connection_starts_the_back_off_over);
}
