# Diagnostics: the Device log (ESP_LOG capture into a ring buffer), the Job history and the reset reason.
# Pure C++ over esp_log, tested on the linux host target against the real esp_log.
idf_component_register(
    SRCS "LogRing.cpp"
         "LogLineParser.cpp"
         "DeviceLog.cpp"
         "JobHistory.cpp"
         "ResetReasonMap.cpp"
    INCLUDE_DIRS "include"
    REQUIRES esp_system log printer
)
