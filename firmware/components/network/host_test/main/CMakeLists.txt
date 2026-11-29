# MemoryHostnameStore is shared with the settings component's host test.
set(settings_test_dir "${CMAKE_CURRENT_LIST_DIR}/../../../settings/host_test/main")
# ManualClock is shared with the printer component's host test.
set(printer_test_dir "${CMAKE_CURRENT_LIST_DIR}/../../../printer/host_test/main")

idf_component_register(
    SRCS "test_main.cpp"
         "test_scan_list.cpp"
         "test_reconnect_backoff.cpp"
         "test_boot_button_hold.cpp"
         "test_dns_responder.cpp"
         "test_setup_portal.cpp"
    INCLUDE_DIRS "." "${settings_test_dir}" "${printer_test_dir}"
    REQUIRES diagnostics network printer settings unity log
)
