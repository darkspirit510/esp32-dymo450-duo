# Printer core: session, status poller, DYMO encoder and job runner. Pure C++ behind the UsbTransport seam,
# so it builds for esp32s3 and the linux host-test target alike.
idf_component_register(
    SRCS "EndpointMap.cpp"
         "PrinterSession.cpp"
         "StatusPoller.cpp"
         "DymoEncoder.cpp"
         "JobIdGenerator.cpp"
         "JobRunner.cpp"
         "PrinterCore.cpp"
         "MediaSlug.cpp"
    INCLUDE_DIRS "include"
    PRIV_REQUIRES log
)
