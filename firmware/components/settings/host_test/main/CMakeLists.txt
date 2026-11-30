idf_component_register(
    SRCS "test_main.cpp"
         "test_last_media_recorder.cpp"
         "test_hostname_setting.cpp"
         "test_ntp_server_setting.cpp"
         "test_calibration_table.cpp"
         "test_calibration_blob.cpp"
    INCLUDE_DIRS "."
    REQUIRES settings printer unity
)
