idf_component_register(
    SRCS "test_main.cpp"
         "FakePrinter.cpp"
         "test_endpoint_map.cpp"
         "test_printer_session.cpp"
         "test_status_poller.cpp"
         "test_dymo_encoder.cpp"
         "test_job_id_generator.cpp"
         "test_job_runner.cpp"
    REQUIRES printer unity
)
