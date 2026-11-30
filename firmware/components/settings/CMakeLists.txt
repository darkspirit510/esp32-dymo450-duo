# Device settings as pure C++ behind store interfaces; the NVS-backed stores live with the app in main/.
idf_component_register(
    SRCS "LastMediaRecorder.cpp"
         "HostnameSetting.cpp"
         "NtpServerSetting.cpp"
         "CalibrationTable.cpp"
         "CalibrationBlob.cpp"
    INCLUDE_DIRS "include"
    REQUIRES printer
)
