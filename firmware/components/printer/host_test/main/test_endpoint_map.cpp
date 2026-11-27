#include <cstdint>

#include "printer/EndpointMap.h"
#include "unity.h"

using printer::EndpointMap;
using printer::Printer;

namespace {

// The 450 Duo's configuration descriptor as measured by the driver spike (#7).
const uint8_t kDuo450[] = {
    0x09, 0x02, 0x37, 0x00, 0x02, 0x01, 0x00, 0xc0, 0x01,
    0x09, 0x04, 0x00, 0x00, 0x02, 0x07, 0x01, 0x02, 0x00,
    0x07, 0x05, 0x82, 0x02, 0x40, 0x00, 0x00,
    0x07, 0x05, 0x02, 0x02, 0x40, 0x00, 0x00,
    0x09, 0x04, 0x01, 0x00, 0x02, 0x07, 0x01, 0x02, 0x00,
    0x07, 0x05, 0x85, 0x02, 0x40, 0x00, 0x00,
    0x07, 0x05, 0x05, 0x02, 0x40, 0x00, 0x00,
};

// Same layout with other addresses and a 16-byte label IN, like the older Duo.
const uint8_t kOtherAddresses[] = {
    0x09, 0x02, 0x37, 0x00, 0x02, 0x01, 0x00, 0xc0, 0x01,
    0x09, 0x04, 0x00, 0x00, 0x02, 0x07, 0x01, 0x02, 0x00,
    0x07, 0x05, 0x01, 0x02, 0x40, 0x00, 0x00,
    0x07, 0x05, 0x81, 0x02, 0x10, 0x00, 0x00,
    0x09, 0x04, 0x01, 0x00, 0x02, 0x07, 0x01, 0x02, 0x00,
    0x07, 0x05, 0x82, 0x02, 0x40, 0x00, 0x00,
    0x07, 0x05, 0x02, 0x02, 0x40, 0x00, 0x00,
};

// Label interface only: no tape printer.
const uint8_t kLabelOnly[] = {
    0x09, 0x02, 0x20, 0x00, 0x01, 0x01, 0x00, 0xc0, 0x01,
    0x09, 0x04, 0x00, 0x00, 0x02, 0x07, 0x01, 0x02, 0x00,
    0x07, 0x05, 0x82, 0x02, 0x40, 0x00, 0x00,
    0x07, 0x05, 0x02, 0x02, 0x40, 0x00, 0x00,
};

void test_reads_the_450_duo_endpoints_from_its_descriptor() {
    const auto map = EndpointMap::parse(kDuo450);

    TEST_ASSERT_TRUE(map.has_value());
    TEST_ASSERT_EQUAL_HEX8(0x82, map->in(Printer::Label));
    TEST_ASSERT_EQUAL_HEX8(0x02, map->out(Printer::Label));
    TEST_ASSERT_EQUAL_HEX8(0x85, map->in(Printer::Tape));
    TEST_ASSERT_EQUAL_HEX8(0x05, map->out(Printer::Tape));
    TEST_ASSERT_EQUAL_UINT16(64, map->inPacketSize(Printer::Label));
    TEST_ASSERT_EQUAL_UINT16(64, map->inPacketSize(Printer::Tape));
}

void test_other_endpoint_addresses_are_taken_as_they_come() {
    const auto map = EndpointMap::parse(kOtherAddresses);

    TEST_ASSERT_TRUE(map.has_value());
    TEST_ASSERT_EQUAL_HEX8(0x81, map->in(Printer::Label));
    TEST_ASSERT_EQUAL_HEX8(0x01, map->out(Printer::Label));
    TEST_ASSERT_EQUAL_HEX8(0x82, map->in(Printer::Tape));
    TEST_ASSERT_EQUAL_HEX8(0x02, map->out(Printer::Tape));
    TEST_ASSERT_EQUAL_UINT16(16, map->inPacketSize(Printer::Label));
}

void test_endpoint_tells_its_printer() {
    const auto map = EndpointMap::parse(kDuo450);

    TEST_ASSERT_TRUE(map->printerOf(0x82) == Printer::Label);
    TEST_ASSERT_TRUE(map->printerOf(0x02) == Printer::Label);
    TEST_ASSERT_TRUE(map->printerOf(0x85) == Printer::Tape);
    TEST_ASSERT_TRUE(map->printerOf(0x05) == Printer::Tape);
    TEST_ASSERT_FALSE(map->printerOf(0x81).has_value());
}

void test_a_descriptor_without_the_tape_interface_is_rejected() {
    TEST_ASSERT_FALSE(EndpointMap::parse(kLabelOnly).has_value());
}

void test_a_truncated_descriptor_is_rejected() {
    TEST_ASSERT_FALSE(EndpointMap::parse(std::span<const uint8_t>(kDuo450, 40)).has_value());
}

void test_a_zero_length_descriptor_entry_does_not_loop_forever() {
    uint8_t broken[sizeof(kDuo450)];
    for (size_t i = 0; i < sizeof(kDuo450); i++) {
        broken[i] = kDuo450[i];
    }
    broken[9] = 0x00;

    TEST_ASSERT_FALSE(EndpointMap::parse(broken).has_value());
}

void test_the_packet_size_drops_the_high_bandwidth_bits() {
    uint8_t descriptor[sizeof(kDuo450)];
    for (size_t i = 0; i < sizeof(kDuo450); i++) {
        descriptor[i] = kDuo450[i];
    }
    descriptor[23] = 0x08;  // label IN wMaxPacketSize 0x0840

    TEST_ASSERT_EQUAL_UINT16(64, EndpointMap::parse(descriptor)->inPacketSize(Printer::Label));
}

}  // namespace

void runEndpointMapTests() {
    RUN_TEST(test_reads_the_450_duo_endpoints_from_its_descriptor);
    RUN_TEST(test_other_endpoint_addresses_are_taken_as_they_come);
    RUN_TEST(test_endpoint_tells_its_printer);
    RUN_TEST(test_a_descriptor_without_the_tape_interface_is_rejected);
    RUN_TEST(test_a_truncated_descriptor_is_rejected);
    RUN_TEST(test_a_zero_length_descriptor_entry_does_not_loop_forever);
    RUN_TEST(test_the_packet_size_drops_the_high_bandwidth_bits);
}
