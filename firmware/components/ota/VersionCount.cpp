#include "ota/VersionCount.h"

#include <limits>

namespace ota {

namespace {

/// Plain decimal digits that fit 32 bits.
std::optional<uint32_t> number(std::string_view digits) {
    if (digits.empty() || digits.size() > 10) {
        return std::nullopt;
    }
    uint64_t value = 0;
    for (const char c : digits) {
        if (c < '0' || c > '9') {
            return std::nullopt;
        }
        value = value * 10 + static_cast<uint64_t>(c - '0');
    }
    if (value > std::numeric_limits<uint32_t>::max()) {
        return std::nullopt;
    }
    return static_cast<uint32_t>(value);
}

}  // namespace

std::optional<uint32_t> VersionCount::of(std::string_view version) {
    return number(version.substr(0, version.find('-')));
}

std::optional<uint32_t> VersionCount::ofTag(std::string_view tag) {
    if (!tag.starts_with('v')) {
        return std::nullopt;
    }
    return number(tag.substr(1));
}

}  // namespace ota
