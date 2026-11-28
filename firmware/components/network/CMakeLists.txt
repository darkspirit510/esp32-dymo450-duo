# Getting onto the Wi-Fi and staying there, as pure C++: the Setup portal, the scan list, the DNS catch-all
# responder, reconnect back-off and the BOOT-button hold. The esp_wifi, socket and GPIO glue lives in main/.
idf_component_register(
    SRCS "ScanList.cpp"
         "ReconnectBackoff.cpp"
         "BootButtonHold.cpp"
         "DnsResponder.cpp"
         "SetupPortal.cpp"
         "PortalForm.cpp"
         "PortalPages.cpp"
    INCLUDE_DIRS "include"
    REQUIRES settings
    PRIV_REQUIRES log
)
