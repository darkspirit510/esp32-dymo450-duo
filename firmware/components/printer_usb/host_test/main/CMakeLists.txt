idf_component_register(
    SRCS "test_main.cpp"
         "test_usb_host_transport.cpp"
         "../../UsbHostTransport.cpp"
    INCLUDE_DIRS "../../include"
    REQUIRES printer usb_host_mock cmock unity log
)
