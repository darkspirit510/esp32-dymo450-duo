#include <vector>

#include "network/ScanList.h"
#include "network/ScannedNetwork.h"
#include "unity.h"

using network::ScanList;
using network::ScannedNetwork;

void test_each_ssid_is_listed_once_at_its_strongest_signal_strongest_first() {
    const std::vector<ScannedNetwork> scanned = {
        {"ExampleWifi", -71, true},
        {"Guest", -50, false},
        {"ExampleWifi", -48, true},
        {"Workshop", -80, true},
        {"Guest", -66, false},
    };

    const ScanList list(scanned);

    TEST_ASSERT_EQUAL_size_t(3, list.networks().size());
    TEST_ASSERT_EQUAL_STRING("ExampleWifi", list.networks()[0].ssid.c_str());
    TEST_ASSERT_EQUAL_INT(-48, list.networks()[0].rssi);
    TEST_ASSERT_TRUE(list.networks()[0].secured);
    TEST_ASSERT_EQUAL_STRING("Guest", list.networks()[1].ssid.c_str());
    TEST_ASSERT_FALSE(list.networks()[1].secured);
    TEST_ASSERT_EQUAL_STRING("Workshop", list.networks()[2].ssid.c_str());
}

void test_hidden_networks_are_left_out() {
    const std::vector<ScannedNetwork> scanned = {{"", -40, true}, {"ExampleWifi", -60, true}};

    const ScanList list(scanned);

    TEST_ASSERT_EQUAL_size_t(1, list.networks().size());
    TEST_ASSERT_EQUAL_STRING("ExampleWifi", list.networks()[0].ssid.c_str());
}

void test_nothing_scanned_is_an_empty_list() {
    const ScanList list;

    TEST_ASSERT_TRUE(list.networks().empty());
}

void test_signal_bars_go_from_one_to_four() {
    TEST_ASSERT_EQUAL_INT(4, ScanList::bars(-40));
    TEST_ASSERT_EQUAL_INT(4, ScanList::bars(-60));
    TEST_ASSERT_EQUAL_INT(3, ScanList::bars(-61));
    TEST_ASSERT_EQUAL_INT(3, ScanList::bars(-70));
    TEST_ASSERT_EQUAL_INT(2, ScanList::bars(-71));
    TEST_ASSERT_EQUAL_INT(2, ScanList::bars(-80));
    TEST_ASSERT_EQUAL_INT(1, ScanList::bars(-81));
    TEST_ASSERT_EQUAL_INT(1, ScanList::bars(-100));
}

void runScanListTests() {
    RUN_TEST(test_each_ssid_is_listed_once_at_its_strongest_signal_strongest_first);
    RUN_TEST(test_hidden_networks_are_left_out);
    RUN_TEST(test_nothing_scanned_is_an_empty_list);
    RUN_TEST(test_signal_bars_go_from_one_to_four);
}
