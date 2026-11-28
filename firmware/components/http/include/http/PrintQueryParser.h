#pragma once

#include <cstddef>
#include <expected>
#include <string_view>

#include "http/ApiError.h"
#include "printer/PrintRequest.h"

namespace http {

/// Validates `POST /api/print?…` before the body is taken, from the query string and Content-Length alone.
class PrintQueryParser {
public:
    /// The largest legal job: a 325.12 cm tape, 23,040 rows × 16 bytes. Every paper job is smaller.
    static constexpr size_t kMaxBodyBytes = 368640;


    /// Everything but the raster, or the first failed check in the spec's order.
    static std::expected<printer::PrintRequest, ApiError> parse(std::string_view query, size_t contentLength);
};

}  // namespace http
