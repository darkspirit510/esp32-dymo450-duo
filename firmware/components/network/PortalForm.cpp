#include "PortalForm.h"

#include <optional>

namespace network {

namespace {

std::optional<int> hexDigit(char c) {
    if (c >= '0' && c <= '9') {
        return c - '0';
    }
    if (c >= 'a' && c <= 'f') {
        return c - 'a' + 10;
    }
    if (c >= 'A' && c <= 'F') {
        return c - 'A' + 10;
    }
    return std::nullopt;
}

/// `+` is a space and `%XX` a byte; a broken escape is kept as it was written.
std::string decode(std::string_view text) {
    std::string decoded;
    decoded.reserve(text.size());
    for (size_t i = 0; i < text.size(); i++) {
        const char c = text[i];
        if (c == '+') {
            decoded += ' ';
            continue;
        }
        if (c == '%' && i + 2 < text.size()) {
            const auto high = hexDigit(text[i + 1]);
            const auto low = hexDigit(text[i + 2]);
            if (high && low) {
                decoded += static_cast<char>(*high << 4 | *low);
                i += 2;
                continue;
            }
        }
        decoded += c;
    }
    return decoded;
}

}  // namespace

PortalForm PortalForm::parse(std::string_view body) {
    PortalForm form;
    while (!body.empty()) {
        const size_t end = body.find('&');
        const std::string_view pair = body.substr(0, end);
        body = end == std::string_view::npos ? std::string_view() : body.substr(end + 1);
        const size_t equals = pair.find('=');
        const std::string_view name = pair.substr(0, equals);
        const std::string value = equals == std::string_view::npos ? std::string() : decode(pair.substr(equals + 1));
        if (name == "ssid") {
            form.ssid = value;
        } else if (name == "password") {
            form.password = value;
        } else if (name == "hostname") {
            form.hostname = value;
        }
    }
    return form;
}

}  // namespace network
