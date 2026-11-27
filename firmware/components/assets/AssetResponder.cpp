#include "assets/AssetResponder.h"

namespace assets {

namespace {

constexpr std::string_view kIndexPath = "/index.html";
constexpr std::string_view kImmutable = "public, max-age=31536000, immutable";
constexpr std::string_view kRevalidate = "no-cache";

std::string_view trim(std::string_view value) {
    while (!value.empty() && (value.front() == ' ' || value.front() == '\t')) {
        value.remove_prefix(1);
    }
    while (!value.empty() && (value.back() == ' ' || value.back() == '\t')) {
        value.remove_suffix(1);
    }
    return value;
}

/// True if the comma-separated If-None-Match header names `etag` (or is `*`).
/// Weak comparison, as RFC 9110 requires for If-None-Match: a `W/` prefix is ignored.
bool matches(std::string_view ifNoneMatch, std::string_view etag) {
    while (!ifNoneMatch.empty()) {
        const size_t comma = ifNoneMatch.find(',');
        std::string_view candidate = trim(ifNoneMatch.substr(0, comma));
        if (candidate.starts_with("W/")) {
            candidate.remove_prefix(2);
        }
        if (candidate == etag || candidate == "*") {
            return true;
        }
        if (comma == std::string_view::npos) {
            break;
        }
        ifNoneMatch.remove_prefix(comma + 1);
    }
    return false;
}

}  // namespace

AssetResponder::AssetResponder(
    std::span<const Asset> table
)
    : table_(table) {}

AssetResponse AssetResponder::respond(std::string_view uri, std::string_view ifNoneMatch) const {
    std::string_view path = uri.substr(0, uri.find('?'));
    if (path == "/") {
        path = kIndexPath;
    }
    for (const Asset& asset : table_) {
        if (asset.path != path) {
            continue;
        }
        const std::string_view cacheControl = asset.immutable ? kImmutable : kRevalidate;
        if (matches(ifNoneMatch, asset.etag)) {
            return AssetResponse{304, {}, {}, cacheControl, asset.etag, {}};
        }
        return AssetResponse{200, asset.contentType, asset.contentEncoding, cacheControl, asset.etag, asset.body};
    }
    return AssetResponse{404, {}, {}, {}, {}, {}};
}

}  // namespace assets
