#pragma once

#include <cstdint>
#include <optional>
#include <string_view>

namespace ota {

/// The `<count>` of a Version (`142-gabc1234[-dirty]`) or of a release tag (`v142`). "Newer" compares only this.
class VersionCount {
public:
    static std::optional<uint32_t> of(std::string_view version);
    /// `v` and the count, nothing else.
    static std::optional<uint32_t> ofTag(std::string_view tag);
};

}  // namespace ota
