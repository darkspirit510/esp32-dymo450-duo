#include <cstdlib>

#include "unity.h"

void runPrintQueryParserTests();
void runStatusJsonTests();
void runDeviceJsonTests();
void runDesignerApiTests();
void runContractFixtureTests();
void runHttpServerTests();

extern "C" void app_main(void) {
    UNITY_BEGIN();
    runPrintQueryParserTests();
    runStatusJsonTests();
    runDeviceJsonTests();
    runDesignerApiTests();
    runContractFixtureTests();
    runHttpServerTests();
    std::exit(UNITY_END());
}
