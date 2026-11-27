#include <cstdlib>

#include "unity.h"

void runUsbHostTransportTests();

extern "C" void app_main(void) {
    UNITY_BEGIN();
    runUsbHostTransportTests();
    std::exit(UNITY_END());
}
