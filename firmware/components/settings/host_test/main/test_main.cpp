#include <cstdlib>

#include "unity.h"

void runLastMediaRecorderTests();
void runHostnameSettingTests();

extern "C" void app_main(void) {
    UNITY_BEGIN();
    runLastMediaRecorderTests();
    runHostnameSettingTests();
    std::exit(UNITY_END());
}
