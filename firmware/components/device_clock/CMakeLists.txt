# The Device clock: uptime plus one per-boot offset set by NTP or the browser. Pure C++, tested on the linux host.
idf_component_register(
    SRCS "DeviceClock.cpp"
    INCLUDE_DIRS "include"
    REQUIRES printer
)
