#include "http/PrintQueryParser.h"

#include <algorithm>
#include <array>
#include <optional>
#include <string>

#include "http/ApiNames.h"
#include "http/QueryParams.h"
#include "printer/DymoEncoder.h"
#include "printer/MediaSlug.h"

namespace http {

namespace {

constexpr uint64_t kMaxCopies = 99;
/// The `media` slug, when it is one of `printer`'s (see MediaSlug).
std::optional<std::string> mediaOf(const QueryParams& params, printer::Printer printer) {
    const auto slug = params.text("media");
    if (!slug || printer::MediaSlug::printerOf(*slug) != printer) {
        return std::nullopt;
    }
    return std::string(*slug);
}

/// The common parameters and the printer's own: `tapeType` for tape, `pageLength` for paper.
bool onlyKnown(const QueryParams& params, printer::Printer printer) {
    constexpr std::array<std::string_view, 5> kCommon = {"printer", "bytesPerRow", "rows", "copies", "media"};
    const std::string_view own = printer == printer::Printer::Tape ? "tapeType" : "pageLength";
    return params.onlyNames([&](std::string_view name) {
        return name == own || std::find(kCommon.begin(), kCommon.end(), name) != kCommon.end();
    });
}

}  // namespace

std::expected<printer::PrintRequest, ApiError> PrintQueryParser::parse(std::string_view query, size_t contentLength) {
    const auto params = QueryParams::parse(query);
    if (!params) {
        return std::unexpected(ApiError::BadRequest);
    }

    // The geometry check needs these three; without them there is nothing to check against.
    const auto printer = ApiNames::printerFrom(params->text("printer"));
    const auto bytesPerRow = params->number("bytesPerRow");
    const auto rows = params->number("rows");
    if (!printer || !bytesPerRow || !rows) {
        return std::unexpected(ApiError::BadRequest);
    }
    const uint64_t headBytes = *printer == printer::Printer::Tape ? printer::DymoEncoder::kTapeHeadBytes
                                                                  : printer::DymoEncoder::kLabelHeadBytes;
    if (*bytesPerRow == 0 || *rows == 0 || *bytesPerRow > headBytes || *bytesPerRow * *rows != contentLength) {
        return std::unexpected(ApiError::BadGeometry);
    }
    if (contentLength > kMaxBodyBytes) {
        return std::unexpected(ApiError::TooLarge);
    }

    const auto copies = params->number("copies", 1, kMaxCopies);
    auto media = mediaOf(*params, *printer);
    if (!copies || !media || !onlyKnown(*params, *printer)) {
        return std::unexpected(ApiError::BadRequest);
    }
    printer::PrintRequest request;
    if (*printer == printer::Printer::Tape) {
        const auto tapeType = params->number("tapeType", 0, UINT8_MAX);
        if (!tapeType) {
            return std::unexpected(ApiError::BadRequest);
        }
        request.tapeType = static_cast<uint8_t>(*tapeType);
    } else {
        const auto pageLength = params->number("pageLength", 1, UINT16_MAX);
        if (!pageLength) {
            return std::unexpected(ApiError::BadRequest);
        }
        request.pageLength = static_cast<uint16_t>(*pageLength);
    }
    request.printer = *printer;
    request.bytesPerRow = static_cast<uint8_t>(*bytesPerRow);
    request.rows = static_cast<uint32_t>(*rows);
    request.copies = static_cast<uint8_t>(*copies);
    request.media = std::move(*media);
    return request;
}

}  // namespace http
