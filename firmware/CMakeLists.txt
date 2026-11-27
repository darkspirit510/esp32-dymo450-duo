cmake_minimum_required(VERSION 3.22)

# One Version for firmware and UI. scripts/build-firmware passes -DDYMO_VERSION; otherwise git is asked at
# configure time. The cache entry is dropped right away, so a later bare idf.py configure asks git again.
if(DEFINED CACHE{DYMO_VERSION})
    set(PROJECT_VER "${DYMO_VERSION}")
    unset(DYMO_VERSION CACHE)
else()
    execute_process(
        COMMAND "${CMAKE_CURRENT_LIST_DIR}/../scripts/version"
        OUTPUT_VARIABLE PROJECT_VER
        OUTPUT_STRIP_TRAILING_WHITESPACE
        COMMAND_ERROR_IS_FATAL ANY
    )
endif()

include($ENV{IDF_PATH}/tools/cmake/project.cmake)
idf_build_set_property(CXX_COMPILE_OPTIONS "-std=gnu++2b" APPEND)
project(dymo450duo)
