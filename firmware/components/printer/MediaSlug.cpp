#include "printer/MediaSlug.h"

#include <algorithm>

namespace printer {

namespace {

constexpr std::string_view kTapePrefix = "tape-";
constexpr std::string_view kPaperPrefix = "paper-";

bool isSlugCharacter(char c) {
    return (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c == '-';
}

}  // namespace

std::optional<Printer> MediaSlug::printerOf(std::string_view slug) {
    if (slug.size() > kMaxLength || !std::all_of(slug.begin(), slug.end(), isSlugCharacter)) {
        return std::nullopt;
    }
    if (slug.starts_with(kTapePrefix) && slug.size() > kTapePrefix.size()) {
        return Printer::Tape;
    }
    if (slug.starts_with(kPaperPrefix) && slug.size() > kPaperPrefix.size()) {
        return Printer::Label;
    }
    return std::nullopt;
}

}  // namespace printer
