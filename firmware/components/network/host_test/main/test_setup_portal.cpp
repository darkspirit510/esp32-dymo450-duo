#include <array>
#include <cstring>
#include <string>
#include <vector>

#include "LogCapture.h"
#include "ManualClock.h"
#include "MemoryHostnameStore.h"
#include "RecordingSetupStation.h"
#include "network/PortalReply.h"
#include "diagnostics/DeviceLog.h"
#include "diagnostics/LogEntry.h"
#include "network/SetupPortal.h"
#include "settings/HostnameSetting.h"
#include "unity.h"

using network::PortalReply;
using network::ScannedNetwork;
using network::SetupPortal;

namespace {

constexpr const char* kPassword = "dummy-secret-1234";

/// A portal on a Setup mode access point, its boot scan already taken.
class PortalRig {
public:
    PortalRig() : hostname(store), portal(station, hostname) {
        station.nextScan = {{"Workshop", -82, true}, {"ExampleWifi", -51, true}, {"Guest", -64, false}};
        portal.scan();
    }

    MemoryHostnameStore store;
    settings::HostnameSetting hostname;
    RecordingSetupStation station;
    SetupPortal portal;
};

void assertContains(const std::string& expected, const std::string& text) {
    TEST_ASSERT_NOT_NULL_MESSAGE(strstr(text.c_str(), expected.c_str()), ("missing: " + expected).c_str());
}

void assertLacks(const std::string& unexpected, const std::string& text) {
    TEST_ASSERT_NULL_MESSAGE(strstr(text.c_str(), unexpected.c_str()), ("present: " + unexpected).c_str());
}

void assertRedirect(const char* location, const PortalReply& reply) {
    TEST_ASSERT_EQUAL_INT(303, reply.status);
    TEST_ASSERT_EQUAL_STRING(location, reply.location.c_str());
}

size_t positionOf(const std::string& needle, const std::string& text) {
    const size_t at = text.find(needle);
    TEST_ASSERT_NOT_EQUAL_MESSAGE(std::string::npos, at, ("missing: " + needle).c_str());
    return at;
}

}  // namespace

void test_the_access_point_is_named_after_the_last_mac_bytes() {
    const std::array<uint8_t, 6> mac = {0x00, 0x00, 0x5e, 0x00, 0x53, 0x0a};

    TEST_ASSERT_EQUAL_STRING("DYMO-Setup-530A", SetupPortal::accessPointName(mac).c_str());
}

void test_the_form_lists_the_scanned_networks_strongest_first_with_bars_and_locks() {
    PortalRig rig;

    const PortalReply form = rig.portal.form();

    TEST_ASSERT_EQUAL_INT(200, form.status);
    const std::string& html = form.body;
    TEST_ASSERT_TRUE(positionOf("ExampleWifi", html) < positionOf("Guest", html));
    TEST_ASSERT_TRUE(positionOf("Guest", html) < positionOf("Workshop", html));
    assertContains(R"(data-ssid="ExampleWifi" data-bars="4" data-secured="1")", html);
    assertContains(R"(data-ssid="Guest" data-bars="3" data-secured="0")", html);
    assertContains(R"(data-ssid="Workshop" data-bars="1" data-secured="1")", html);
    assertContains("\xf0\x9f\x94\x92", html);
}

void test_the_form_offers_other_network_rescan_with_its_warning_and_an_optional_hostname() {
    PortalRig rig;

    const std::string html = rig.portal.form().body;

    assertContains("Other network\xe2\x80\xa6", html);
    assertContains(R"(action="/rescan")", html);
    assertContains("The connection to this page may drop for a moment.", html);
    assertContains(R"(name="hostname")", html);
    assertContains(R"(placeholder="dymo")", html);
}

void test_ssids_are_escaped_in_the_form() {
    PortalRig rig;
    rig.station.nextScan = {{"<script>\"x\"&", -50, false}};
    rig.portal.rescan();

    const std::string html = rig.portal.form().body;

    assertLacks("<script>\"x\"", html);
    assertContains("&lt;script&gt;&quot;x&quot;&amp;", html);
}

void test_rescan_scans_again_and_goes_back_to_the_form() {
    PortalRig rig;
    rig.station.nextScan = {{"Attic", -55, true}};

    assertRedirect("/", rig.portal.rescan());

    TEST_ASSERT_EQUAL_INT(2, rig.station.scans);
    assertContains("Attic", rig.portal.form().body);
    assertLacks("Workshop", rig.portal.form().body);
}

void test_submitting_joins_the_network_and_shows_the_result_page() {
    PortalRig rig;

    assertRedirect("/result", rig.portal.submit("ssid=ExampleWifi&password=dummy-secret-1234&hostname="));

    TEST_ASSERT_EQUAL_size_t(1, rig.station.joins.size());
    TEST_ASSERT_EQUAL_STRING("ExampleWifi", rig.station.joins[0].ssid.c_str());
    TEST_ASSERT_EQUAL_STRING(kPassword, rig.station.joins[0].password.c_str());
    const PortalReply result = rig.portal.result(0);
    TEST_ASSERT_EQUAL_INT(200, result.status);
    assertContains("Connecting to ExampleWifi", result.body);
    assertContains(R"(http-equiv="refresh")", result.body);
}

void test_the_form_fields_are_url_decoded() {
    PortalRig rig;

    rig.portal.submit("ssid=Caf%C3%A9+Wifi&password=p%40ss+word%2B1");

    TEST_ASSERT_EQUAL_STRING("Caf\xc3\xa9 Wifi", rig.station.joins[0].ssid.c_str());
    TEST_ASSERT_EQUAL_STRING("p@ss word+1", rig.station.joins[0].password.c_str());
}

void test_an_open_network_needs_no_password() {
    PortalRig rig;

    assertRedirect("/result", rig.portal.submit("ssid=Guest&password="));

    TEST_ASSERT_EQUAL_STRING("", rig.station.joins[0].password.c_str());
}

void test_a_hostname_given_in_the_form_is_saved_once_the_join_worked() {
    PortalRig rig;

    rig.portal.submit("ssid=Guest&hostname=shelf-printer");
    TEST_ASSERT_EQUAL_STRING("dymo", rig.hostname.current().c_str());
    rig.portal.onConnected("192.0.2.10", 0);

    TEST_ASSERT_EQUAL_STRING("shelf-printer", rig.hostname.current().c_str());
}

void test_a_failed_join_stores_no_hostname() {
    PortalRig rig;

    rig.portal.submit("ssid=Guest&hostname=shelf-printer");
    rig.portal.onConnectFailed();

    TEST_ASSERT_EQUAL_STRING("dymo", rig.hostname.current().c_str());
    TEST_ASSERT_EQUAL_INT(0, rig.store.saves);
}

void test_a_failed_rescan_keeps_the_networks_already_listed() {
    PortalRig rig;
    rig.station.failScans = true;

    assertRedirect("/", rig.portal.rescan());

    assertContains("ExampleWifi", rig.portal.form().body);
}

void test_a_bad_form_is_shown_again_with_its_error_and_nothing_is_joined() {
    PortalRig rig;

    const PortalReply noSsid = rig.portal.submit("ssid=&password=dummy-secret-1234");
    const PortalReply shortPassword = rig.portal.submit("ssid=ExampleWifi&password=short");
    const PortalReply badHostname = rig.portal.submit("ssid=ExampleWifi&password=dummy-secret-1234&hostname=-x");

    TEST_ASSERT_EQUAL_INT(400, noSsid.status);
    assertContains("Choose a network", noSsid.body);
    TEST_ASSERT_EQUAL_INT(400, shortPassword.status);
    assertContains("8 to 63 characters", shortPassword.body);
    assertContains(R"(value="ExampleWifi")", shortPassword.body);
    TEST_ASSERT_EQUAL_INT(400, badHostname.status);
    assertContains("Not a valid hostname", badHostname.body);
    TEST_ASSERT_EQUAL_size_t(0, rig.station.joins.size());
    TEST_ASSERT_EQUAL_STRING("dymo", rig.hostname.current().c_str());
}

void test_the_success_page_shows_the_local_name_and_the_leased_ip() {
    PortalRig rig;
    rig.portal.submit("ssid=ExampleWifi&password=dummy-secret-1234&hostname=shelf-printer");

    rig.portal.onConnected("192.0.2.10", 1000);
    const std::string html = rig.portal.result(1500).body;

    assertContains("http://shelf-printer.local", html);
    assertContains("http://192.0.2.10", html);
    assertLacks(R"(http-equiv="refresh")", html);
}

void test_a_failed_join_says_so_and_links_back_to_the_form() {
    PortalRig rig;
    rig.portal.submit("ssid=ExampleWifi&password=dummy-secret-1234");

    rig.portal.onConnectFailed();
    const std::string html = rig.portal.result(0).body;

    assertContains("Could not join ExampleWifi", html);
    assertContains(R"(href="/")", html);
}

void test_the_result_page_without_a_join_goes_back_to_the_form() {
    PortalRig rig;

    assertRedirect("/", rig.portal.result(0));
}

void test_any_other_page_is_sent_to_the_portal_so_the_captive_sheet_opens() {
    PortalRig rig;

    const PortalReply reply = rig.portal.elsewhere();

    TEST_ASSERT_EQUAL_INT(302, reply.status);
    TEST_ASSERT_EQUAL_STRING("http://192.168.4.1/", reply.location.c_str());
}

void test_the_access_point_stays_up_until_the_success_page_had_time_to_show() {
    PortalRig rig;
    rig.portal.submit("ssid=ExampleWifi&password=dummy-secret-1234");
    TEST_ASSERT_FALSE(rig.portal.accessPointMayStop(0));

    rig.portal.onConnected("192.0.2.10", 1000);
    TEST_ASSERT_FALSE(rig.portal.accessPointMayStop(2000));
    rig.portal.result(3000);

    TEST_ASSERT_FALSE(rig.portal.accessPointMayStop(3000 + SetupPortal::kShownGraceMs - 1));
    TEST_ASSERT_TRUE(rig.portal.accessPointMayStop(3000 + SetupPortal::kShownGraceMs));
}

void test_the_access_point_stops_after_a_while_even_if_nobody_looks() {
    PortalRig rig;
    rig.portal.submit("ssid=ExampleWifi&password=dummy-secret-1234");
    rig.portal.onConnected("192.0.2.10", 1000);

    TEST_ASSERT_FALSE(rig.portal.accessPointMayStop(1000 + SetupPortal::kUnseenGraceMs - 1));
    TEST_ASSERT_TRUE(rig.portal.accessPointMayStop(1000 + SetupPortal::kUnseenGraceMs));
}

void test_the_wi_fi_password_is_never_logged_or_echoed() {
    const LogCapture log;
    PortalRig rig;

    const PortalReply refused = rig.portal.submit("ssid=ExampleWifi&password=dummy-secret-1234&hostname=-bad-");
    rig.portal.submit("ssid=ExampleWifi&password=dummy-secret-1234");
    rig.portal.onConnectFailed();
    rig.portal.submit("ssid=ExampleWifi&password=dummy-secret-1234");
    rig.portal.onConnected("192.0.2.10", 0);
    const std::string success = rig.portal.result(0).body;

    // The SSID is logged, so the capture works; the password never is, at any level.
    assertContains("ExampleWifi", log.lines());
    assertLacks(kPassword, log.lines());
    assertLacks(kPassword, refused.body);
    assertLacks(kPassword, success);
}

void test_the_wi_fi_password_never_reaches_the_device_log_even_with_verbose_logging() {
    ManualClock clock;
    std::vector<uint8_t> storage(16384);
    diagnostics::DeviceLog deviceLog(storage, clock);
    deviceLog.install();
    deviceLog.setVerbose(true);
    PortalRig rig;

    rig.portal.submit("ssid=ExampleWifi&password=dummy-secret-1234&hostname=-bad-");
    rig.portal.submit("ssid=ExampleWifi&password=dummy-secret-1234");
    rig.portal.onConnectFailed();
    rig.portal.submit("ssid=ExampleWifi&password=dummy-secret-1234");
    rig.portal.onConnected("192.0.2.10", 0);
    rig.portal.result(0);

    std::string kept;
    deviceLog.readAfter(0, [&](const diagnostics::LogEntry& entry) {
        kept += std::string(entry.tag) + ": " + std::string(entry.msg) + "\n";
    });
    deviceLog.uninstall();
    esp_log_level_set("*", ESP_LOG_VERBOSE);

    assertContains("ExampleWifi", kept);
    assertLacks(kPassword, kept);
}

void runSetupPortalTests() {
    RUN_TEST(test_the_access_point_is_named_after_the_last_mac_bytes);
    RUN_TEST(test_the_form_lists_the_scanned_networks_strongest_first_with_bars_and_locks);
    RUN_TEST(test_the_form_offers_other_network_rescan_with_its_warning_and_an_optional_hostname);
    RUN_TEST(test_ssids_are_escaped_in_the_form);
    RUN_TEST(test_rescan_scans_again_and_goes_back_to_the_form);
    RUN_TEST(test_submitting_joins_the_network_and_shows_the_result_page);
    RUN_TEST(test_the_form_fields_are_url_decoded);
    RUN_TEST(test_an_open_network_needs_no_password);
    RUN_TEST(test_a_hostname_given_in_the_form_is_saved_once_the_join_worked);
    RUN_TEST(test_a_failed_join_stores_no_hostname);
    RUN_TEST(test_a_failed_rescan_keeps_the_networks_already_listed);
    RUN_TEST(test_a_bad_form_is_shown_again_with_its_error_and_nothing_is_joined);
    RUN_TEST(test_the_success_page_shows_the_local_name_and_the_leased_ip);
    RUN_TEST(test_a_failed_join_says_so_and_links_back_to_the_form);
    RUN_TEST(test_the_result_page_without_a_join_goes_back_to_the_form);
    RUN_TEST(test_any_other_page_is_sent_to_the_portal_so_the_captive_sheet_opens);
    RUN_TEST(test_the_access_point_stays_up_until_the_success_page_had_time_to_show);
    RUN_TEST(test_the_access_point_stops_after_a_while_even_if_nobody_looks);
    RUN_TEST(test_the_wi_fi_password_is_never_logged_or_echoed);
    RUN_TEST(test_the_wi_fi_password_never_reaches_the_device_log_even_with_verbose_logging);
}
