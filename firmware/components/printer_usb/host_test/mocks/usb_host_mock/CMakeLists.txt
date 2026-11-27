# CMock mock of esp-usb's usb_host.h for the linux target, like esp-usb's own usb_host_full_mock. The registry
# package of espressif/usb leaves out its test mocks and registers no component on linux, so this mocks the header
# of the package the host test downloads (main/idf_component.yml).
idf_build_get_property(project_dir PROJECT_DIR)
set(usb_dir "${project_dir}/managed_components/espressif__usb")
if(NOT EXISTS "${usb_dir}/include/usb/usb_host.h")
    message(FATAL_ERROR "espressif/usb was not downloaded to ${usb_dir}")
endif()

idf_component_mock(
    INCLUDE_DIRS "${usb_dir}/include"
                 "${usb_dir}/include/usb"
    MOCK_HEADER_FILES "${usb_dir}/include/usb/usb_host.h"
    REQUIRES freertos esp_hw_support
)
