#include "http/QueryParams.h"

#include <algorithm>
#include <charconv>

namespace http {

namespace {

/// Enough for epoch milliseconds; from_chars still rejects anything beyond uint64_t.
constexpr size_t kMaxDigits = 19;

}  // namespace

std::optional<QueryParams> QueryParams::parse(std::string_view query) {
    QueryParams params;
    if (query.empty()) {
        return params;
    }
    while (true) {
        const size_t amp = query.find('&');
        const std::string_view pair = query.substr(0, amp);
        const size_t eq = pair.find('=');
        if (eq == std::string_view::npos || eq == 0) {
            return std::nullopt;
        }
        if (!params.params_.emplace(std::string(pair.substr(0, eq)), std::string(pair.substr(eq + 1))).second) {
            return std::nullopt;
        }
        if (amp == std::string_view::npos) {
            return params;
        }
        query.remove_prefix(amp + 1);
    }
}

QueryParams QueryParams::lenient(std::string_view query) {
    QueryParams params;
    while (!query.empty()) {
        const size_t amp = query.find('&');
        const std::string_view pair = query.substr(0, amp);
        const size_t eq = pair.find('=');
        if (eq != std::string_view::npos && eq != 0) {
            params.params_.emplace(std::string(pair.substr(0, eq)), std::string(pair.substr(eq + 1)));
        }
        if (amp == std::string_view::npos) {
            break;
        }
        query.remove_prefix(amp + 1);
    }
    return params;
}

std::optional<std::string_view> QueryParams::text(std::string_view name) const {
    const auto it = params_.find(name);
    if (it == params_.end()) {
        return std::nullopt;
    }
    return std::string_view(it->second);
}

std::optional<uint64_t> QueryParams::number(std::string_view name, uint64_t min, uint64_t max) const {
    const auto value = text(name);
    if (!value || value->empty() || value->size() > kMaxDigits) {
        return std::nullopt;
    }
    uint64_t parsed = 0;
    const char* last = value->data() + value->size();
    const auto [end, error] = std::from_chars(value->data(), last, parsed);
    if (error != std::errc() || end != last || parsed < min || parsed > max) {
        return std::nullopt;
    }
    return parsed;
}

bool QueryParams::onlyNames(const std::function<bool(std::string_view)>& known) const {
    return std::all_of(params_.begin(), params_.end(), [&](const auto& param) {
        return known(param.first);
    });
}

}  // namespace http
