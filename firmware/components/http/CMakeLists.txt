# The designer API: pure request parsing, validation and JSON classes, plus HttpServer, the thin esp_http_server
# glue. Both are tested on the linux host target, the glue against the real esp_http_server.
idf_component_register(
    SRCS "HttpServer.cpp"
         "HttpdBodyReader.cpp"
         "PrintQueryParser.cpp"
         "StatusJson.cpp"
         "JsonWriter.cpp"
         "ApiNames.cpp"
         "DeviceJson.cpp"
         "DesignerApi.cpp"
         "DiagnosticsApi.cpp"
         "CalibrationApi.cpp"
         "QueryParams.cpp"
         "RequestBody.cpp"
         "JsonFields.cpp"
         "StatusLine.cpp"
         "OtaApi.cpp"
         "CoreUpdateGate.cpp"
         "UploadImageStream.cpp"
    INCLUDE_DIRS "include"
    REQUIRES assets device_clock diagnostics esp_http_server ota printer settings
    PRIV_REQUIRES log
)
