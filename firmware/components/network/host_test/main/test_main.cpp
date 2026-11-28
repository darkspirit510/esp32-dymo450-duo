#include <cstdlib>

#include "unity.h"

void runScanListTests();
void runReconnectBackoffTests();
void runBootButtonHoldTests();
void runDnsResponderTests();
void runSetupPortalTests();

extern "C" void app_main(void) {
    UNITY_BEGIN();
    runScanListTests();
    runReconnectBackoffTests();
    runBootButtonHoldTests();
    runDnsResponderTests();
    runSetupPortalTests();
    std::exit(UNITY_END());
}
