#pragma once

#include <cstdint>
#include <optional>
#include <string>
#include <string_view>
#include <vector>

namespace http {

/// The members of a flat JSON object, as the Device setting bodies send them (`{ "hostname": "…" }`).
/// Strings, numbers, `true`, `false` and `null` are read; nested objects and arrays are refused.
class JsonFields {
public:
    /// Nothing unless `json` is exactly one well-formed flat object.
    static std::optional<JsonFields> parse(std::string_view json);

    /// The member's decoded text; nothing when it is missing or not a string.
    std::optional<std::string> string(std::string_view key) const;
    /// The member's value when it is a whole number in plain digits (an optional minus, no fraction or
    /// exponent) of at most 18 digits; nothing otherwise.
    std::optional<int64_t> integer(std::string_view key) const;
    /// The member's value when it is `true` or `false`; nothing otherwise.
    std::optional<bool> boolean(std::string_view key) const;

private:
    /// Walks the JSON text; defined in JsonFields.cpp.
    class Cursor;

    struct Member {
        std::string key;
        bool isString = false;
        std::string text;
    };

    std::vector<Member> members_;
};

}  // namespace http
