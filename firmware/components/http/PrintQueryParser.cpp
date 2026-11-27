#include "http/PrintQueryParser.h"

#include <algorithm>
#include <array>
#include <optional>
#include <string>

#include "http/QueryParams.h"
#include "printer/DymoEncoder.h"

namespace http {

namespace {

constexpr uint64_t kMaxCopies = 99;
constexpr size_t kMaxSlugLength = 32;

std::optional<printer::Printer> printerOf(const QueryParams& params) {
    const auto name = params.text("printer");
    if (name == "tape") {
        return printer::Printer::Tape;
    }
    if (name == "label") {
        return printer::Printer::Label;
    }
    return std::nullopt;
}

/// A Media slug of `printer`: `tape-…` or `paper-…`, then `a–z 0–9 -`. The ESP32 has no catalogue, so this
/// is all it can check; it keeps junk out of NVS and the `last.bin` file name.
std::optional<std::string> mediaOf(const QueryParams& params, printer::Printer printer) {
    const auto slug = params.text("media");
    const std::string_view prefix = printer == printer::Printer::Tape ? "tape-" : "paper-";
    if (!slug || slug->size() <= prefix.size() || slug->size() > kMaxSlugLength || !slug->starts_with(prefix)) {
        return std::nullopt;
    }
    const bool plain = std::all_of(slug->begin(), slug->end(), [](char c) {
        return (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c == '-';
    });
    if (!plain) {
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
    const auto printer = printerOf(*params);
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
