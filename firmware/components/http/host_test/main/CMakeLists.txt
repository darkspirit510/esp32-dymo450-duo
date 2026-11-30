# FakePrinter and ManualClock are shared with the printer component's host test.
set(printer_test_dir "${CMAKE_CURRENT_LIST_DIR}/../../../printer/host_test/main")
# ImageBytes, ScriptedReleaseSource, MemoryUpdateRecordStore and RecordingRestart come from the ota component's host test.
set(ota_test_dir "${CMAKE_CURRENT_LIST_DIR}/../../../ota/host_test/main")
# MemoryHostnameStore and RecordingHostnameListener come from the settings component's host test.
set(settings_test_dir "${CMAKE_CURRENT_LIST_DIR}/../../../settings/host_test/main")

idf_component_register(
    SRCS "test_main.cpp"
         "test_json_writer.cpp"
         "test_print_query_parser.cpp"
         "test_status_json.cpp"
         "test_device_json.cpp"
         "test_designer_api.cpp"
         "test_diagnostics_api.cpp"
         "test_calibration_api.cpp"
         "test_ota_api.cpp"
         "test_contract_fixture.cpp"
         "test_approval_goldens.cpp"
         "test_http_server.cpp"
         "${printer_test_dir}/FakePrinter.cpp"
    INCLUDE_DIRS "." "${printer_test_dir}" "${settings_test_dir}" "${ota_test_dir}"
    REQUIRES assets device_clock diagnostics http ota printer settings unity freertos log
)
# The contract fixture and the approval goldens; read at run time from the source tree.
target_compile_definitions(${COMPONENT_LIB} PRIVATE FIXTURE_DIR="${CMAKE_CURRENT_LIST_DIR}/../fixtures")
