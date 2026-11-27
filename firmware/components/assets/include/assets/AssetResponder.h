#pragma once

#include <span>
#include <string_view>

#include "assets/Asset.h"
#include "assets/AssetResponse.h"

namespace assets {

/// Answers GET / and GET /assets/* from the embedded table: hashed files with long-lived
/// cache headers, index.html revalidated by ETag.
class AssetResponder {
public:
    explicit AssetResponder(
        std::span<const Asset> table
    );

    /// `uri` may carry a query string; `ifNoneMatch` is the raw request header, empty if absent.
    AssetResponse respond(std::string_view uri, std::string_view ifNoneMatch) const;

private:
    std::span<const Asset> table_;
};

}  // namespace assets
