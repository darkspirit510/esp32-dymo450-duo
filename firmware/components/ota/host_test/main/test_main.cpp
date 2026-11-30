#include <cstdlib>

#include "unity.h"

void runAppImageTests();
void runReleaseJsonTests();
void runUpdateCheckTests();
void runUpdaterTests();
void runLastUpdateTests();
void runSelfTestTests();

extern "C" void app_main(void) {
    UNITY_BEGIN();
    runAppImageTests();
    runReleaseJsonTests();
    runUpdateCheckTests();
    runUpdaterTests();
    runLastUpdateTests();
    runSelfTestTests();
    std::exit(UNITY_END());
}
