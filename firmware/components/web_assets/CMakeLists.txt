# The SPA, embedded: generated/assets.cpp comes from scripts/build-web. This build never runs npm.
set(table "${CMAKE_CURRENT_LIST_DIR}/generated/assets.cpp")
if(NOT EXISTS "${table}")
    message(FATAL_ERROR "web asset table missing (${table}); run scripts/build-web first")
endif()

idf_component_register(
    SRCS "${table}"
    INCLUDE_DIRS "include"
    REQUIRES assets
)
