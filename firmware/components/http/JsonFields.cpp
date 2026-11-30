#include "http/JsonFields.h"

#include <cstdint>

namespace http {

class JsonFields::Cursor {
public:
    explicit Cursor(
        std::string_view text
    )
        : text_(text) {}

    void skipSpace() {
        while (at_ < text_.size() && (text_[at_] == ' ' || text_[at_] == '\t' || text_[at_] == '\n' ||
                                      text_[at_] == '\r')) {
            at_++;
        }
    }

    bool done() const {
        return at_ >= text_.size();
    }

    char peek() const {
        return done() ? '\0' : text_[at_];
    }

    bool take(char expected) {
        if (peek() != expected) {
            return false;
        }
        at_++;
        return true;
    }

    bool takeWord(std::string_view word) {
        if (text_.substr(at_, word.size()) != word) {
            return false;
        }
        at_ += word.size();
        return true;
    }

    /// A string after its opening quote, escapes decoded to UTF-8.
    std::optional<std::string> string() {
        std::string decoded;
        while (!done()) {
            const char c = text_[at_++];
            if (c == '"') {
                return decoded;
            }
            if (static_cast<unsigned char>(c) < 0x20) {
                return std::nullopt;
            }
            if (c != '\\') {
                decoded += c;
                continue;
            }
            if (done()) {
                return std::nullopt;
            }
            const char escape = text_[at_++];
            switch (escape) {
                case '"':
                case '\\':
                case '/':
                    decoded += escape;
                    break;
                case 'b':
                    decoded += '\b';
                    break;
                case 'f':
                    decoded += '\f';
                    break;
                case 'n':
                    decoded += '\n';
                    break;
                case 'r':
                    decoded += '\r';
                    break;
                case 't':
                    decoded += '\t';
                    break;
                case 'u':
                    if (!unicode(decoded)) {
                        return std::nullopt;
                    }
                    break;
                default:
                    return std::nullopt;
            }
        }
        return std::nullopt;
    }

    /// A number's text: optional minus, digits, optional fraction and exponent; nothing if it is none.
    std::optional<std::string_view> number() {
        const size_t start = at_;
        take('-');
        if (!digits()) {
            return std::nullopt;
        }
        if (take('.') && !digits()) {
            return std::nullopt;
        }
        if (peek() == 'e' || peek() == 'E') {
            at_++;
            if (!take('+')) {
                take('-');
            }
            if (!digits()) {
                return std::nullopt;
            }
        }
        return text_.substr(start, at_ - start);
    }

private:
    bool digits() {
        const size_t start = at_;
        while (peek() >= '0' && peek() <= '9') {
            at_++;
        }
        return at_ > start;
    }

    std::optional<uint32_t> hex4() {
        if (at_ + 4 > text_.size()) {
            return std::nullopt;
        }
        uint32_t value = 0;
        for (int i = 0; i < 4; i++) {
            const char c = text_[at_++];
            value <<= 4;
            if (c >= '0' && c <= '9') {
                value |= static_cast<uint32_t>(c - '0');
            } else if (c >= 'a' && c <= 'f') {
                value |= static_cast<uint32_t>(c - 'a' + 10);
            } else if (c >= 'A' && c <= 'F') {
                value |= static_cast<uint32_t>(c - 'A' + 10);
            } else {
                return std::nullopt;
            }
        }
        return value;
    }

    /// `\uXXXX` (after the `u`), a surrogate pair included, appended as UTF-8.
    bool unicode(std::string& into) {
        auto code = hex4();
        if (!code || (*code >= 0xdc00 && *code <= 0xdfff)) {
            return false;
        }
        if (*code >= 0xd800 && *code <= 0xdbff) {
            if (!takeWord("\\u")) {
                return false;
            }
            const auto low = hex4();
            if (!low || *low < 0xdc00 || *low > 0xdfff) {
                return false;
            }
            code = 0x10000 + ((*code - 0xd800) << 10) + (*low - 0xdc00);
        }
        const uint32_t c = *code;
        if (c < 0x80) {
            into += static_cast<char>(c);
        } else if (c < 0x800) {
            into += static_cast<char>(0xc0 | c >> 6);
            into += static_cast<char>(0x80 | (c & 0x3f));
        } else if (c < 0x10000) {
            into += static_cast<char>(0xe0 | c >> 12);
            into += static_cast<char>(0x80 | (c >> 6 & 0x3f));
            into += static_cast<char>(0x80 | (c & 0x3f));
        } else {
            into += static_cast<char>(0xf0 | c >> 18);
            into += static_cast<char>(0x80 | (c >> 12 & 0x3f));
            into += static_cast<char>(0x80 | (c >> 6 & 0x3f));
            into += static_cast<char>(0x80 | (c & 0x3f));
        }
        return true;
    }

    std::string_view text_;
    size_t at_ = 0;
};

std::optional<JsonFields> JsonFields::parse(std::string_view json) {
    Cursor cursor(json);
    JsonFields fields;
    cursor.skipSpace();
    if (!cursor.take('{')) {
        return std::nullopt;
    }
    cursor.skipSpace();
    bool first = true;
    while (!cursor.take('}')) {
        if (!first && !cursor.take(',')) {
            return std::nullopt;
        }
        first = false;
        cursor.skipSpace();
        if (!cursor.take('"')) {
            return std::nullopt;
        }
        auto key = cursor.string();
        cursor.skipSpace();
        if (!key || !cursor.take(':')) {
            return std::nullopt;
        }
        cursor.skipSpace();
        Member member{std::move(*key), false, {}};
        if (cursor.take('"')) {
            auto text = cursor.string();
            if (!text) {
                return std::nullopt;
            }
            member.isString = true;
            member.text = std::move(*text);
        } else if (cursor.takeWord("true")) {
            member.text = "true";
        } else if (cursor.takeWord("false")) {
            member.text = "false";
        } else if (!cursor.takeWord("null")) {
            const auto number = cursor.number();
            if (!number) {
                return std::nullopt;
            }
            member.text = std::string(*number);
        }
        fields.members_.push_back(std::move(member));
        cursor.skipSpace();
    }
    cursor.skipSpace();
    if (!cursor.done()) {
        return std::nullopt;
    }
    return fields;
}

std::optional<std::string> JsonFields::string(std::string_view key) const {
    for (const auto& member : members_) {
        if (member.key == key) {
            if (!member.isString) {
                return std::nullopt;
            }
            return member.text;
        }
    }
    return std::nullopt;
}

std::optional<int64_t> JsonFields::integer(std::string_view key) const {
    constexpr size_t kMaxDigits = 18;
    for (const auto& member : members_) {
        if (member.key != key) {
            continue;
        }
        if (member.isString) {
            return std::nullopt;
        }
        std::string_view text = member.text;
        const bool negative = !text.empty() && text.front() == '-';
        if (negative) {
            text.remove_prefix(1);
        }
        if (text.empty() || text.size() > kMaxDigits) {
            return std::nullopt;
        }
        int64_t value = 0;
        for (const char c : text) {
            if (c < '0' || c > '9') {
                return std::nullopt;
            }
            value = value * 10 + (c - '0');
        }
        return negative ? -value : value;
    }
    return std::nullopt;
}

std::optional<bool> JsonFields::boolean(std::string_view key) const {
    for (const auto& member : members_) {
        if (member.key == key) {
            if (member.isString || (member.text != "true" && member.text != "false")) {
                return std::nullopt;
            }
            return member.text == "true";
        }
    }
    return std::nullopt;
}

}  // namespace http
