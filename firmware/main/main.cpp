#include <algorithm>
#include <array>
#include <mutex>
#include <span>
#include <string>

#include "BootButtonWatch.h"
#include "CaptiveDns.h"
#include "EspFlashTarget.h"
#include "EspRestart.h"
#include "GithubReleaseSource.h"
#include "HttpsInstaller.h"
#include "MdnsAnnouncer.h"
#include "NetifNetworkInfo.h"
#include "NvsCalibrationStore.h"
#include "NvsCredentialStore.h"
#include "NvsHostnameStore.h"
#include "NvsLastMediaStore.h"
#include "NvsNtpServerStore.h"
#include "NvsUpdateRecordStore.h"
#include "PortalServer.h"
#include "SntpClient.h"
#include "UptimeClock.h"
#include "WifiManager.h"
#include "assets/AssetResponder.h"
#include "device_clock/DeviceClock.h"
#include "diagnostics/DeviceLog.h"
#include "diagnostics/JobHistory.h"
#include "diagnostics/ResetReasonMap.h"
#include "esp_app_desc.h"
#include "esp_event.h"
#include "esp_log.h"
#include "esp_mac.h"
#include "esp_netif.h"
#include "esp_ota_ops.h"
#include "esp_random.h"
#include "esp_system.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "http/CalibrationApi.h"
#include "http/DesignerApi.h"
#include "http/DiagnosticsApi.h"
#include "http/CoreUpdateGate.h"
#include "http/HttpServer.h"
#include "http/OtaApi.h"
#include "network/SetupPortal.h"
#include "esp_heap_caps.h"
#include "nvs_flash.h"
#include "ota/LastUpdate.h"
#include "ota/SelfTest.h"
#include "ota/UpdateCheck.h"
#include "ota/Updater.h"
#include "printer/JobIdGenerator.h"
#include "printer/PrinterCore.h"
#include "printer_usb/UsbHostTransport.h"
#include "sdkconfig.h"
#include "settings/CalibrationTable.h"
#include "settings/HostnameSetting.h"
#include "settings/LastMediaRecorder.h"
#include "settings/NtpServerSetting.h"
#include "usb/usb_host.h"
#include "web_assets/EmbeddedAssets.h"

namespace {

constexpr const char* kTag = "main";
/// One pass of the printer task: USB events, then the status poller and job runner.
constexpr TickType_t kPrinterPass = pdMS_TO_TICKS(10);
/// How often Setup mode checks whether the access point may close.
constexpr TickType_t kSetupPass = pdMS_TO_TICKS(500);
/// The Device log ring in PSRAM: about 1,000 lines.
constexpr size_t kDeviceLogBytes = 64 * 1024;
/// How often the update task looks whether the daily check is due, and the self-test at its checks.
constexpr TickType_t kUpdatePass = pdMS_TO_TICKS(30 * 1000);
constexpr TickType_t kSelfTestPass = pdMS_TO_TICKS(500);
/// TLS with the certificate bundle needs more than the default task stack.
constexpr uint32_t kTlsStackBytes = 10240;

/// lwIP's socket table is shared by everything. A web server takes its open connections plus 3 of its own (the
/// portal and the designer's server never run together), Setup mode's captive DNS 1, and the update check or a
/// GitHub install 2 (an HTTPS request and its redirect). With the default 10, a browser's kept-alive connections
/// filled the table: Check now failed with "Failed to create socket" and Setup mode refused connections (ENFILE).
constexpr int kServerSockets = std::max(http::HttpServer::kMaxOpenSockets, PortalServer::kMaxOpenSockets) + 3;
constexpr int kCaptiveDnsSockets = 1;
constexpr int kOutgoingSockets = 2;
static_assert(CONFIG_LWIP_MAX_SOCKETS >= kServerSockets + kCaptiveDnsSockets + kOutgoingSockets,
              "raise CONFIG_LWIP_MAX_SOCKETS in sdkconfig.defaults");

printer_usb::UsbHostTransport* usbTransport = nullptr;
printer::PrinterCore* printerCore = nullptr;
NetifNetworkInfo* stationInfo = nullptr;
ota::UpdateCheck* updateCheck = nullptr;
ota::LastUpdate* lastUpdate = nullptr;
const ota::SelfTest* selfTest = nullptr;
const http::HttpServer* httpServer = nullptr;
bool usbHostInstalled = false;

void initNvs() {
    esp_err_t err = nvs_flash_init();
    if (err == ESP_ERR_NVS_NO_FREE_PAGES || err == ESP_ERR_NVS_NEW_VERSION_FOUND) {
        ESP_LOGW(kTag, "NVS unreadable (%s), erasing", esp_err_to_name(err));
        ESP_ERROR_CHECK(nvs_flash_erase());
        err = nvs_flash_init();
    }
    ESP_ERROR_CHECK(err);
}

/// The USB host library's own event loop.
void usbDaemon(void*) {
    while (true) {
        uint32_t flags = 0;
        usb_host_lib_handle_events(portMAX_DELAY, &flags);
    }
}

/// Delivers USB events and ticks the core under its mutex, then sleeps unlocked so HTTP requests get in.
void printerTask(void*) {
    while (true) {
        {
            const std::lock_guard<std::mutex> lock(printerCore->mutex());
            usbTransport->handleEvents(0);
            printerCore->tick();
        }
        vTaskDelay(kPrinterPass);
    }
}

/// Setup mode: scan once, open DYMO-Setup-XXXX with the DNS catch-all and the portal, and return once a join
/// worked and the success page had its time. The station carries on in Station mode afterwards.
void runSetupMode(WifiManager& wifi, settings::HostnameSetting& hostname, const printer::Clock& clock) {
    ESP_LOGI(kTag, "no stored Wi-Fi: Setup mode");
    ESP_ERROR_CHECK(wifi.startSetupScan());
    static network::SetupPortal portal(wifi, hostname);
    // Before the access point is up, so the scan can't move its channel under a connected phone.
    portal.scan();

    // The last MAC bytes, as Settings shows the station MAC.
    std::array<uint8_t, 6> mac{};
    esp_read_mac(mac.data(), ESP_MAC_WIFI_STA);
    ESP_ERROR_CHECK(wifi.startAccessPoint(network::SetupPortal::accessPointName(mac), portal));
    static CaptiveDns dns;
    ESP_ERROR_CHECK(dns.start());
    static PortalServer portalServer(portal, clock);
    ESP_ERROR_CHECK(portalServer.start());

    while (!portal.accessPointMayStop(clock.nowMs())) {
        vTaskDelay(kSetupPass);
    }
    portalServer.stop();
    dns.stop();
    wifi.finishSetup();
}

bool stationHasIp() {
    return stationInfo->read().ip.has_value();
}

/// The daily update check: once the station has an IP after boot, then every 24 h. Failures stay silent.
void updateCheckTask(void*) {
    while (true) {
        if (stationHasIp()) {
            updateCheck->tick();
        }
        vTaskDelay(kUpdatePass);
    }
}

/// The first boot of a new app: marks it valid once httpd, the USB host and the station IP are up, or rolls back.
void selfTestTask(void*) {
    while (true) {
        const ota::SelfTestChecks checks{httpServer->running(), usbHostInstalled, stationHasIp()};
        const auto verdict = selfTest->check(checks);
        if (verdict == ota::SelfTestVerdict::Passed) {
            ESP_LOGI(kTag, "self-test passed: keeping this firmware");
            esp_ota_mark_app_valid_cancel_rollback();
            lastUpdate->confirm();
            vTaskDelete(nullptr);
        }
        if (verdict == ota::SelfTestVerdict::Failed) {
            ESP_LOGE(kTag, "self-test failed (httpd %d, USB host %d, IP %d): rolling back", checks.httpdRunning,
                     checks.usbHostInstalled, checks.stationIp);
            esp_ota_mark_app_invalid_rollback_and_reboot();
        }
        vTaskDelay(kSelfTestPass);
    }
}

/// True on the first boot of an image the bootloader will roll back unless it is marked valid.
bool pendingVerify(const esp_partition_t* running) {
    esp_ota_img_states_t state = ESP_OTA_IMG_UNDEFINED;
    return esp_ota_get_state_partition(running, &state) == ESP_OK && state == ESP_OTA_IMG_PENDING_VERIFY;
}

/// The Device log as the ESP_LOG output, before anything else logs.
diagnostics::DeviceLog& startDeviceLog(const printer::Clock& clock) {
    auto* bytes = static_cast<uint8_t*>(heap_caps_malloc(kDeviceLogBytes, MALLOC_CAP_SPIRAM));
    if (bytes == nullptr) {
        ESP_ERROR_CHECK(ESP_ERR_NO_MEM);
    }
    static diagnostics::DeviceLog log(std::span<uint8_t>(bytes, kDeviceLogBytes), clock);
    log.install();
    return log;
}

}  // namespace

extern "C" void app_main(void) {
    static const UptimeClock clock;
    // The 60 s for the new app's self-test run from boot.
    static const ota::SelfTest firstBootTest(clock);
    selfTest = &firstBootTest;
    diagnostics::DeviceLog& deviceLog = startDeviceLog(clock);
    const esp_app_desc_t* app = esp_app_get_description();
    const char* version = app->version;
    ESP_LOGI(kTag, "DYMO label designer %s (web %s)", version, web_assets::kWebVersion);

    initNvs();
    ESP_ERROR_CHECK(esp_netif_init());
    ESP_ERROR_CHECK(esp_event_loop_create_default());

    static NvsHostnameStore hostnameStore;
    static settings::HostnameSetting hostname(hostnameStore);
    static NvsCredentialStore credentials;
    static WifiManager wifi(credentials, clock);
    ESP_ERROR_CHECK(wifi.init());
    static MdnsAnnouncer mdns;
    if (mdns.start(hostname.current()) == ESP_OK) {
        hostname.setListener(&mdns);
    }
    static BootButtonWatch bootButton(wifi, clock);
    ESP_ERROR_CHECK(bootButton.start());

    static printer_usb::UsbHostTransport transport;
    static const std::string bootId = printer::JobIdGenerator::bootIdFrom(esp_random());
    static printer::PrinterCore core(transport, clock, bootId);
    static NvsLastMediaStore lastMediaStore;
    static settings::LastMediaRecorder lastMedia(lastMediaStore);
    static diagnostics::JobHistory history(clock);
    core.runner().addObserver(&lastMedia);
    core.runner().addObserver(&history);
    static NvsCalibrationStore calibrationStore;
    static settings::CalibrationTable calibration(calibrationStore);
    core.runner().setCalibration(&calibration);
    usbTransport = &transport;
    printerCore = &core;

    usb_host_config_t host{};
    host.intr_flags = ESP_INTR_FLAG_LEVEL1;
    ESP_ERROR_CHECK(usb_host_install(&host));
    usbHostInstalled = true;
    xTaskCreate(usbDaemon, "usb_daemon", 4096, nullptr, 5, nullptr);
    ESP_ERROR_CHECK(transport.start());
    xTaskCreate(printerTask, "printer", 6144, nullptr, 5, nullptr);

    static device_clock::DeviceClock deviceClock(clock);
    static NvsNtpServerStore ntpServerStore;
    static settings::NtpServerSetting ntpServer(ntpServerStore);
    static SntpClient sntp(ntpServer, deviceClock);
    ntpServer.setListener(&sntp);
    // Before the station joins, so DHCP asks for option 42.
    ESP_ERROR_CHECK(sntp.start());

    static NetifNetworkInfo network;
    stationInfo = &network;

    const esp_partition_t* running = esp_ota_get_running_partition();
    const bool pending = pendingVerify(running);
    static NvsUpdateRecordStore updateRecords;
    const esp_partition_t* invalid = esp_ota_get_last_invalid_partition();
    static ota::LastUpdate lastUpdateOutcome(
        updateRecords, running->label, pending, invalid == nullptr ? std::nullopt : std::optional<std::string>(invalid->label));
    lastUpdate = &lastUpdateOutcome;
    static EspFlashTarget flash;
    static EspRestart restart;
    static http::CoreUpdateGate gate(core);
    static ota::Updater updater(gate, updateRecords, restart, ota::ImageRules{app->project_name, CONFIG_IDF_FIRMWARE_CHIP_ID});
    static GithubReleaseSource github;
    static ota::UpdateCheck check(github, clock, version);
    updateCheck = &check;
    static HttpsInstaller installer(updater);
    static http::OtaApi otaApi(updater, check, lastUpdateOutcome, flash, installer);

    static http::DesignerApi api(core, lastMedia, hostname, ntpServer, sntp, deviceClock, network, wifi, otaApi, version);
    static http::DiagnosticsApi diagnosticsApi(
        core, history, deviceLog, diagnostics::ResetReasonMap::from(esp_reset_reason()), bootId);
    static const assets::AssetResponder responder{web_assets::embeddedAssets()};
    static http::CalibrationApi calibrationApi(core, calibration);
    static http::HttpServer server(responder, api, diagnosticsApi, calibrationApi, otaApi);
    httpServer = &server;
    if (pending) {
        ESP_LOGI(kTag, "new firmware on %s: self-test running", running->label);
        xTaskCreate(selfTestTask, "self_test", 4096, nullptr, 5, nullptr);
    }
    xTaskCreate(updateCheckTask, "update_check", kTlsStackBytes, nullptr, 4, nullptr);

    if (const auto stored = credentials.load()) {
        ESP_ERROR_CHECK(wifi.joinStored(*stored));
    } else {
        runSetupMode(wifi, hostname, clock);
    }
    // Port 80 is the portal's during Setup mode, the designer's afterwards.
    ESP_ERROR_CHECK(server.start());
}
