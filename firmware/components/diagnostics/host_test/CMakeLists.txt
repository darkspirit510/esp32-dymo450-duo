# Host test for the diagnostics component: the log ring, the ESP_LOG capture against the real esp_log on the
# linux target, the Job history and the reset reasons. Build for linux and run the .elf (scripts/test firmware).
cmake_minimum_required(VERSION 3.22)

set(EXTRA_COMPONENT_DIRS
    "${CMAKE_CURRENT_LIST_DIR}/.."
    "${CMAKE_CURRENT_LIST_DIR}/../../printer"
)
set(COMPONENTS main)

include($ENV{IDF_PATH}/tools/cmake/project.cmake)
idf_build_set_property(CXX_COMPILE_OPTIONS "-std=gnu++2b" APPEND)
project(diagnostics_host_test)
