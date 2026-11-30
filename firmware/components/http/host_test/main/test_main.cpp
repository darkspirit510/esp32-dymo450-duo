#include <cstdio>
#include <cstdlib>

#include "esp_log.h"
#include "unity.h"

void runJsonWriterTests();
void runPrintQueryParserTests();
void runStatusJsonTests();
void runDeviceJsonTests();
void runDesignerApiTests();
void runDiagnosticsApiTests();
void runCalibrationApiTests();
void runOtaApiTests();
void runContractFixtureTests();
void runApprovalGoldenTests();
void runHttpServerTests();

/// A failed assertion leaves the test without running its destructors, so a Device log a test installed could
/// stay the ESP_LOG output after its rig is gone; every test ends on the plain console output again.
extern "C" void tearDown(void) {
    esp_log_set_vprintf(&std::vprintf);
    esp_log_level_set("*", ESP_LOG_INFO);
}

extern "C" void app_main(void) {
    UNITY_BEGIN();
    runJsonWriterTests();
    runPrintQueryParserTests();
    runStatusJsonTests();
    runDeviceJsonTests();
    runDesignerApiTests();
    runDiagnosticsApiTests();
    runCalibrationApiTests();
    runOtaApiTests();
    runContractFixtureTests();
    runApprovalGoldenTests();
    runHttpServerTests();
    std::exit(UNITY_END());
}
