# Host test for the real USB adapter: UsbHostTransport.cpp against a CMock mock of usb_host.h, linux target
# (scripts/test firmware). The printer_usb component itself is left out so nothing links the real usb_host.
cmake_minimum_required(VERSION 3.22)

set(EXTRA_COMPONENT_DIRS
    "${CMAKE_CURRENT_LIST_DIR}/../../printer"
    "${CMAKE_CURRENT_LIST_DIR}/mocks/usb_host_mock"
)
set(COMPONENTS main)

include($ENV{IDF_PATH}/tools/cmake/project.cmake)
idf_build_set_property(CXX_COMPILE_OPTIONS "-std=gnu++2b" APPEND)
project(printer_usb_host_test)
