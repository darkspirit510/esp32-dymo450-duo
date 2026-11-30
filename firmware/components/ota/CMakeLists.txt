# Updates: the app image check, the update check, the shared update flow, the last update's outcome and the
# self-test. Pure C++ behind seams, tested on the linux host; the esp_ota and esp_https_ota adapters live in main/.
idf_component_register(
    SRCS "AppImage.cpp"
         "ImageRules.cpp"
         "ReleaseJson.cpp"
         "VersionCount.cpp"
         "UpdateCheck.cpp"
         "Updater.cpp"
         "LastUpdate.cpp"
         "SelfTest.cpp"
    INCLUDE_DIRS "include"
    REQUIRES printer
)
