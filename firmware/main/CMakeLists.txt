idf_component_register(
    SRCS "main.cpp"
         "UptimeClock.cpp"
         "NvsLastMediaStore.cpp"
         "NetifNetworkInfo.cpp"
    REQUIRES assets esp_app_format esp_event esp_netif esp_timer esp_wifi espressif__usb http nvs_flash printer
             printer_usb settings web_assets
)
