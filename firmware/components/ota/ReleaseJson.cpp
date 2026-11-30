#include "ota/ReleaseJson.h"

#include <cstddef>

namespace ota {

namespace {

/// Nesting deeper than this is no release reply; it also keeps the recursion's stack use bounded.
constexpr int kMaxDepth = 16;

/// Walks one JSON text, keeping only what the caller asks for.
class Scanner {
public:
    explicit Scanner(
        std::string_view text
    )
        : text_(text) {}

    /// The top-level object's `key` string; nothing if the text is not one well-formed object.
    std::optional<std::string> topLevelString(std::string_view key) {
        skipSpace();
        if (!take('{')) {
            return std::nullopt;
        }
        std::optional<std::string> found;
        skipSpace();
        if (take('}')) {
            return finished() ? found : std::nullopt;
        }
        while (true) {
            skipSpace();
            const auto name = string();
            skipSpace();
            if (!name || !take(':')) {
                return std::nullopt;
            }
            skipSpace();
            if (*name == key && peek() == '"') {
                found = string();
                if (!found) {
                    return std::nullopt;
                }
            } else if (!value(1)) {
                return std::nullopt;
            }
            skipSpace();
            if (take('}')) {
                break;
            }
            if (!take(',')) {
                return std::nullopt;
            }
        }
        return finished() ? found : std::nullopt;
    }

private:
    bool value(int depth) {
        if (depth > kMaxDepth) {
            return false;
        }
        skipSpace();
        const char c = peek();
        if (c == '"') {
            return string().has_value();
        }
        if (c == '{' || c == '[') {
            return container(depth, c == '{' ? '}' : ']', c == '{');
        }
        // Numbers, true, false, null: their characters, without checking them further.
        const size_t start = at_;
        while (at_ < text_.size() && literalChar(text_[at_])) {
            at_++;
        }
        return at_ > start;
    }

    bool container(int depth, char close, bool object) {
        at_++;
        skipSpace();
        if (take(close)) {
            return true;
        }
        while (true) {
            skipSpace();
            if (object) {
                if (!string()) {
                    return false;
                }
                skipSpace();
                if (!take(':')) {
                    return false;
                }
            }
            if (!value(depth + 1)) {
                return false;
            }
            skipSpace();
            if (take(close)) {
                return true;
            }
            if (!take(',')) {
                return false;
            }
        }
    }

    /// A string with its escapes resolved; `\uXXXX` is kept as written, since only ASCII tags matter.
    std::optional<std::string> string() {
        if (!take('"')) {
            return std::nullopt;
        }
        std::string value;
        while (at_ < text_.size()) {
            const char c = text_[at_++];
            if (c == '"') {
                return value;
            }
            if (c != '\\') {
                value.push_back(c);
                continue;
            }
            if (at_ >= text_.size()) {
                return std::nullopt;
            }
            const char escaped = text_[at_++];
            switch (escaped) {
                case 'n':
                    value.push_back('\n');
                    break;
                case 't':
                    value.push_back('\t');
                    break;
                case 'r':
                    value.push_back('\r');
                    break;
                case 'b':
                    value.push_back('\b');
                    break;
                case 'f':
                    value.push_back('\f');
                    break;
                case 'u':
                    value.append("\\u");
                    break;
                default:
                    value.push_back(escaped);
                    break;
            }
        }
        return std::nullopt;
    }

    static bool literalChar(char c) {
        return (c >= '0' && c <= '9') || (c >= 'a' && c <= 'z') || c == '-' || c == '+' || c == '.' || c == 'E';
    }

    void skipSpace() {
        while (at_ < text_.size() && (text_[at_] == ' ' || text_[at_] == '\n' || text_[at_] == '\r' || text_[at_] == '\t')) {
            at_++;
        }
    }

    char peek() const {
        return at_ < text_.size() ? text_[at_] : '\0';
    }

    bool take(char c) {
        if (peek() != c) {
            return false;
        }
        at_++;
        return true;
    }

    bool finished() {
        skipSpace();
        return at_ == text_.size();
    }

    std::string_view text_;
    size_t at_ = 0;
};

}  // namespace

std::optional<std::string> ReleaseJson::tagName(std::string_view json) {
    return Scanner(json).topLevelString("tag_name");
}

}  // namespace ota
