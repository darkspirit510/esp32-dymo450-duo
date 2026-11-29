#include <cstdlib>

#include "unity.h"

void runLogRingTests();
void runLogLineParserTests();
void runDeviceLogTests();
void runJobHistoryTests();
void runResetReasonTests();

extern "C" void app_main(void) {
    UNITY_BEGIN();
    runLogRingTests();
    runLogLineParserTests();
    runDeviceLogTests();
    runJobHistoryTests();
    runResetReasonTests();
    std::exit(UNITY_END());
}
