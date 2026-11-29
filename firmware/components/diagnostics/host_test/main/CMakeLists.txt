# ManualClock is shared with the printer component's host test.
set(printer_test_dir "${CMAKE_CURRENT_LIST_DIR}/../../../printer/host_test/main")

idf_component_register(
    SRCS "test_main.cpp"
         "test_log_ring.cpp"
         "test_log_line_parser.cpp"
         "test_device_log.cpp"
         "test_job_history.cpp"
         "test_reset_reason.cpp"
    INCLUDE_DIRS "." "${printer_test_dir}"
    REQUIRES diagnostics printer unity log esp_system
)
