#include <cstring>
#include <string>

#include "http/DeviceJson.h"
#include "http/DeviceView.h"
#include "unity.h"

using http::DeviceJson;
using http::DeviceView;
using printer::Printer;
using settings::LastMedia;

namespace {

/// Automatic, SNTP not running, never synced.
const std::string kEmptyNtp = R"("ntp":{"configured":"","inUse":null,"lastSyncAgoS":null},)";

DeviceView onTheNetwork() {
    DeviceView view;
    view.version = "142-gabc1234";
    view.hostname = "dymo";
    view.network.ip = "192.0.2.10";
    view.network.ssid = "ExampleWifi";
    view.network.rssi = -58;
    view.network.mac = "00:00:5e:00:53:01";
    return view;
}

}  // namespace

void test_device_of_the_spec_example() {
    DeviceView view = onTheNetwork();
    view.lastMedia.label = "paper-28x89";
    view.lastMedia.tape = LastMedia::Tape{"tape-12", 0};
    view.lastMedia.latest = Printer::Tape;

    TEST_ASSERT_EQUAL_STRING(
        (R"({"version":"142-gabc1234","hostname":"dymo","ip":"192.0.2.10","ssid":"ExampleWifi","rssi":-58,)"
         R"("mac":"00:00:5e:00:53:01",)" +
         kEmptyNtp +
         R"("lastMedia":{"label":"paper-28x89","tape":{"media":"tape-12","tapeType":0},"latest":"tape"}})")
            .c_str(),
        DeviceJson::build(view).c_str());
}

void test_last_media_fields_are_absent_when_nothing_was_recorded() {
    TEST_ASSERT_EQUAL_STRING(
        (R"({"version":"142-gabc1234","hostname":"dymo","ip":"192.0.2.10","ssid":"ExampleWifi","rssi":-58,)"
         R"("mac":"00:00:5e:00:53:01",)" +
         kEmptyNtp + R"("lastMedia":{}})")
            .c_str(),
        DeviceJson::build(onTheNetwork()).c_str());
}

void test_only_the_label_printer_recorded() {
    DeviceView view = onTheNetwork();
    view.lastMedia.label = "paper-25x54";
    view.lastMedia.latest = Printer::Label;

    const std::string json = DeviceJson::build(view);

    TEST_ASSERT_NOT_NULL(strstr(json.c_str(), R"("lastMedia":{"label":"paper-25x54","latest":"label"}})"));
}

void test_off_the_network_ip_ssid_and_rssi_are_null() {
    DeviceView view = onTheNetwork();
    view.network.ip.reset();
    view.network.ssid.reset();
    view.network.rssi.reset();

    const std::string json = DeviceJson::build(view);

    TEST_ASSERT_NOT_NULL(strstr(json.c_str(), R"("hostname":"dymo","ip":null,"ssid":null,"rssi":null,)"));
}

void test_an_ssid_is_escaped() {
    DeviceView view = onTheNetwork();
    view.network.ssid = std::string("say \"hi\"\\\x01");

    const std::string json = DeviceJson::build(view);

    TEST_ASSERT_NOT_NULL(strstr(json.c_str(), R"("ssid":"say \"hi\"\\\u0001",)"));
}

void test_the_ntp_object_of_the_spec_example() {
    DeviceView view = onTheNetwork();
    view.ntp.inUse = "pool.ntp.org";
    view.ntp.lastSyncAgoS = 120;

    const std::string json = DeviceJson::build(view);

    TEST_ASSERT_NOT_NULL(strstr(json.c_str(), R"("ntp":{"configured":"","inUse":"pool.ntp.org","lastSyncAgoS":120},)"));
}

void test_a_configured_ntp_server_is_reported_as_stored() {
    DeviceView view = onTheNetwork();
    view.ntp.configured = "time.example.com";
    view.ntp.inUse = "time.example.com";

    const std::string json = DeviceJson::build(view);

    TEST_ASSERT_NOT_NULL(strstr(
        json.c_str(), R"("ntp":{"configured":"time.example.com","inUse":"time.example.com","lastSyncAgoS":null},)"));
}

void runDeviceJsonTests() {
    RUN_TEST(test_device_of_the_spec_example);
    RUN_TEST(test_last_media_fields_are_absent_when_nothing_was_recorded);
    RUN_TEST(test_only_the_label_printer_recorded);
    RUN_TEST(test_off_the_network_ip_ssid_and_rssi_are_null);
    RUN_TEST(test_an_ssid_is_escaped);
    RUN_TEST(test_the_ntp_object_of_the_spec_example);
    RUN_TEST(test_a_configured_ntp_server_is_reported_as_stored);
}
