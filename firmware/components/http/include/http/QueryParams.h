#pragma once

#include <cstdint>
#include <functional>
#include <map>
#include <optional>
#include <string>
#include <string_view>

namespace http {

/// A query string's parameters, read strictly: `a=1&b=2`, every pair with a name and `=`, no name twice.
/// Values are not percent-decoded: every legal value is plain `a–z 0–9 -`, so an encoded one fails its own check.
class QueryParams {
public:
    /// Empty if the query is malformed.
    static std::optional<QueryParams> parse(std::string_view query);
    /// Never fails: pairs without a name or `=` are skipped, and a repeated name keeps its first value.
    static QueryParams lenient(std::string_view query);

    std::optional<std::string_view> text(std::string_view name) const;
    /// Plain decimal digits within `min`–`max`: no sign, no spaces, no hex.
    std::optional<uint64_t> number(std::string_view name, uint64_t min = 0, uint64_t max = UINT32_MAX) const;
    /// Every parameter's name passes `known`.
    bool onlyNames(const std::function<bool(std::string_view)>& known) const;

private:
    std::map<std::string, std::string, std::less<>> params_;
};

}  // namespace http
