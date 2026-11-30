# Host test for the http component: the pure API classes, the contract fixture and smoke tests against the real
# esp_http_server on the linux target. Build for linux and run the .elf (scripts/test firmware).
cmake_minimum_required(VERSION 3.22)

set(EXTRA_COMPONENT_DIRS
    "${CMAKE_CURRENT_LIST_DIR}/.."
    "${CMAKE_CURRENT_LIST_DIR}/../../printer"
    "${CMAKE_CURRENT_LIST_DIR}/../../assets"
    "${CMAKE_CURRENT_LIST_DIR}/../../settings"
    "${CMAKE_CURRENT_LIST_DIR}/../../device_clock"
    "${CMAKE_CURRENT_LIST_DIR}/../../diagnostics"
    "${CMAKE_CURRENT_LIST_DIR}/../../ota"
)
set(COMPONENTS main)

include($ENV{IDF_PATH}/tools/cmake/project.cmake)
idf_build_set_property(CXX_COMPILE_OPTIONS "-std=gnu++2b" APPEND)
project(http_host_test)
