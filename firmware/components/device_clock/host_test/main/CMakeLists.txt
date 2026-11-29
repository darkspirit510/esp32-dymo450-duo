# ManualClock is shared with the printer component's host test.
set(printer_test_dir "${CMAKE_CURRENT_LIST_DIR}/../../../printer/host_test/main")

idf_component_register(
    SRCS "test_main.cpp"
         "test_device_clock.cpp"
    INCLUDE_DIRS "." "${printer_test_dir}"
    REQUIRES device_clock printer unity
)
