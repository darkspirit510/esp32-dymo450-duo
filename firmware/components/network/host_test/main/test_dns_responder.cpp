#include <array>
#include <cstdint>
#include <vector>

#include "network/DnsResponder.h"
#include "unity.h"

using network::DnsResponder;

namespace {

constexpr std::array<uint8_t, 4> kApAddress = {192, 168, 4, 1};

/// The question `captive.apple.com`, then type and class IN.
std::vector<uint8_t> question(uint16_t type) {
    std::vector<uint8_t> bytes = {7, 'c', 'a', 'p', 't', 'i', 'v', 'e', 5, 'a', 'p', 'p', 'l', 'e', 3, 'c', 'o', 'm', 0};
    bytes.push_back(static_cast<uint8_t>(type >> 8));
    bytes.push_back(static_cast<uint8_t>(type));
    bytes.push_back(0x00);
    bytes.push_back(0x01);
    return bytes;
}

/// A query with id 0xbeef, RD set, one question and `additional` additional records (EDNS OPT).
std::vector<uint8_t> query(uint16_t type, uint8_t additional = 0) {
    std::vector<uint8_t> bytes = {0xbe, 0xef, 0x01, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, additional};
    const auto asked = question(type);
    bytes.insert(bytes.end(), asked.begin(), asked.end());
    if (additional > 0) {
        // An empty EDNS OPT record: root name, type 41, UDP size 1232, no flags, no data.
        const std::vector<uint8_t> opt = {0x00, 0x00, 0x29, 0x04, 0xd0, 0, 0, 0, 0, 0x00, 0x00};
        bytes.insert(bytes.end(), opt.begin(), opt.end());
    }
    return bytes;
}

void assertBytes(const std::vector<uint8_t>& expected, const std::optional<std::vector<uint8_t>>& actual) {
    TEST_ASSERT_TRUE_MESSAGE(actual.has_value(), "no reply");
    TEST_ASSERT_EQUAL_size_t(expected.size(), actual->size());
    TEST_ASSERT_EQUAL_HEX8_ARRAY(expected.data(), actual->data(), expected.size());
}

}  // namespace

void test_an_a_query_for_any_name_is_answered_with_the_access_point() {
    std::vector<uint8_t> expected = {0xbe, 0xef, 0x85, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00};
    const auto asked = question(1);
    expected.insert(expected.end(), asked.begin(), asked.end());
    // A pointer to the question's name, type A, class IN, TTL 60 s, 4 bytes of address.
    const std::vector<uint8_t> answer = {0xc0, 0x0c, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0x00, 0x3c, 0x00, 0x04,
                                         192,  168,  4,    1};
    expected.insert(expected.end(), answer.begin(), answer.end());

    assertBytes(expected, DnsResponder::answer(query(1), kApAddress));
}

void test_the_edns_record_of_a_query_is_left_out_of_the_reply() {
    const auto reply = DnsResponder::answer(query(1, 1), kApAddress);

    TEST_ASSERT_TRUE(reply.has_value());
    TEST_ASSERT_EQUAL_size_t(12 + question(1).size() + 16, reply->size());
    TEST_ASSERT_EQUAL_HEX8(0x00, (*reply)[11]);
}

void test_an_aaaa_query_gets_no_address_so_the_client_falls_back_to_ipv4() {
    std::vector<uint8_t> expected = {0xbe, 0xef, 0x85, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00};
    const auto asked = question(28);
    expected.insert(expected.end(), asked.begin(), asked.end());

    assertBytes(expected, DnsResponder::answer(query(28), kApAddress));
}

void test_a_cut_off_query_or_a_reply_is_ignored() {
    auto cutOff = query(1);
    cutOff.resize(cutOff.size() - 3);
    auto reply = query(1);
    reply[2] |= 0x80;
    const std::vector<uint8_t> header = {0xbe, 0xef, 0x01};

    TEST_ASSERT_FALSE(DnsResponder::answer(cutOff, kApAddress).has_value());
    TEST_ASSERT_FALSE(DnsResponder::answer(reply, kApAddress).has_value());
    TEST_ASSERT_FALSE(DnsResponder::answer(header, kApAddress).has_value());
}

void test_a_name_running_past_the_packet_is_ignored() {
    std::vector<uint8_t> bytes = {0xbe, 0xef, 0x01, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00, 0x00, 60, 'a'};

    TEST_ASSERT_FALSE(DnsResponder::answer(bytes, kApAddress).has_value());
}

void runDnsResponderTests() {
    RUN_TEST(test_an_a_query_for_any_name_is_answered_with_the_access_point);
    RUN_TEST(test_the_edns_record_of_a_query_is_left_out_of_the_reply);
    RUN_TEST(test_an_aaaa_query_gets_no_address_so_the_client_falls_back_to_ipv4);
    RUN_TEST(test_a_cut_off_query_or_a_reply_is_ignored);
    RUN_TEST(test_a_name_running_past_the_packet_is_ignored);
}
