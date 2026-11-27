# Pure C++: no IDF dependencies, so it builds for esp32s3 and the linux host-test target alike.
idf_component_register(
    SRCS "AssetResponder.cpp"
    INCLUDE_DIRS "include"
)
