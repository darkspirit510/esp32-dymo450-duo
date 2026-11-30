#include <cstdlib>

#include "unity.h"

void runLastMediaRecorderTests();
void runHostnameSettingTests();
void runNtpServerSettingTests();
void runCalibrationTableTests();
void runCalibrationBlobTests();

extern "C" void app_main(void) {
    UNITY_BEGIN();
    runLastMediaRecorderTests();
    runHostnameSettingTests();
    runNtpServerSettingTests();
    runCalibrationTableTests();
    runCalibrationBlobTests();
    std::exit(UNITY_END());
}
