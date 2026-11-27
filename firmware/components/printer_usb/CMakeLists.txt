# The real UsbTransport over esp-usb's usb_host. espressif/usb comes from idf_component.yml, which the component
# manager adds to this component's requirements. Its host test builds UsbHostTransport.cpp against a CMock mock
# of usb_host.h instead (host_test/).
idf_component_register(
    SRCS "UsbHostTransport.cpp"
    INCLUDE_DIRS "include"
    REQUIRES printer
    PRIV_REQUIRES log
)
