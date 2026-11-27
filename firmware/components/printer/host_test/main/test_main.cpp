#include <cstdlib>

#include "unity.h"

void runEndpointMapTests();
void runPrinterSessionTests();
void runStatusPollerTests();
void runDymoEncoderTests();
void runJobIdGeneratorTests();
void runJobRunnerTests();

extern "C" void app_main(void) {
    UNITY_BEGIN();
    runEndpointMapTests();
    runPrinterSessionTests();
    runStatusPollerTests();
    runDymoEncoderTests();
    runJobIdGeneratorTests();
    runJobRunnerTests();
    std::exit(UNITY_END());
}
