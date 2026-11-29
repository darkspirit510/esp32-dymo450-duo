#include <cstdlib>

#include "unity.h"

void runDeviceClockTests();

extern "C" void app_main(void) {
    UNITY_BEGIN();
    runDeviceClockTests();
    std::exit(UNITY_END());
}
