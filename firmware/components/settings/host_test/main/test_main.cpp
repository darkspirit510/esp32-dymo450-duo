#include <cstdlib>

#include "unity.h"

void runLastMediaRecorderTests();
void runHostnameSettingTests();
void runNtpServerSettingTests();

extern "C" void app_main(void) {
    UNITY_BEGIN();
    runLastMediaRecorderTests();
    runHostnameSettingTests();
    runNtpServerSettingTests();
    std::exit(UNITY_END());
}
