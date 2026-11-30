idf_component_register(
    SRCS "main.cpp"
         "UptimeClock.cpp"
         "NvsLastMediaStore.cpp"
         "NvsCalibrationStore.cpp"
         "NvsHostnameStore.cpp"
         "NvsNtpServerStore.cpp"
         "SntpClient.cpp"
         "NvsCredentialStore.cpp"
         "NetifNetworkInfo.cpp"
         "MdnsAnnouncer.cpp"
         "WifiManager.cpp"
         "CaptiveDns.cpp"
         "PortalServer.cpp"
         "BootButtonWatch.cpp"
         "NvsUpdateRecordStore.cpp"
         "EspFlashTarget.cpp"
         "HttpsImageStream.cpp"
         "GithubReleaseSource.cpp"
         "EspRestart.cpp"
         "HttpsInstaller.cpp"
    REQUIRES app_update assets device_clock diagnostics esp_app_format esp_driver_gpio esp_event esp_http_client
             esp_http_server esp_https_ota esp_netif esp_timer esp_wifi espressif__usb http lwip mbedtls network
             nvs_flash ota printer printer_usb settings web_assets
)
