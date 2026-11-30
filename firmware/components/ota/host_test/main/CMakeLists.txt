# ManualClock is shared with the printer component's host test.
set(printer_test_dir "${CMAKE_CURRENT_LIST_DIR}/../../../printer/host_test/main")

idf_component_register(
    SRCS "test_main.cpp"
         "test_app_image.cpp"
         "test_release_json.cpp"
         "test_update_check.cpp"
         "test_updater.cpp"
         "test_last_update.cpp"
         "test_self_test.cpp"
    INCLUDE_DIRS "." "${printer_test_dir}"
    REQUIRES ota printer unity
)
