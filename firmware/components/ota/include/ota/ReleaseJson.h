#pragma once

#include <optional>
#include <string>
#include <string_view>

namespace ota {

/// GitHub's `releases/latest` reply. Only the release's own `tag_name` is read; the rest (author, assets, notes)
/// is walked over without being kept.
class ReleaseJson {
public:
    /// The top-level `tag_name` string; nothing if the reply is no JSON object or has none.
    static std::optional<std::string> tagName(std::string_view json);
};

}  // namespace ota
