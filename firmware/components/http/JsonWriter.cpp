#include "http/JsonWriter.h"

#include <cstdio>

namespace http {

JsonWriter& JsonWriter::beginObject() {
    beforeValue();
    out_ += '{';
    hasMember_.push_back(false);
    isArray_.push_back(false);
    return *this;
}

JsonWriter& JsonWriter::endObject() {
    out_ += '}';
    hasMember_.pop_back();
    isArray_.pop_back();
    return *this;
}

JsonWriter& JsonWriter::beginArray() {
    beforeValue();
    out_ += '[';
    hasMember_.push_back(false);
    isArray_.push_back(true);
    return *this;
}

JsonWriter& JsonWriter::endArray() {
    out_ += ']';
    hasMember_.pop_back();
    isArray_.pop_back();
    return *this;
}

JsonWriter& JsonWriter::key(std::string_view name) {
    if (hasMember_.back()) {
        out_ += ',';
    }
    hasMember_.back() = true;
    quoted(name);
    out_ += ':';
    return *this;
}

JsonWriter& JsonWriter::string(std::string_view value) {
    beforeValue();
    quoted(value);
    return *this;
}

JsonWriter& JsonWriter::number(int64_t value) {
    beforeValue();
    out_ += std::to_string(value);
    return *this;
}

JsonWriter& JsonWriter::boolean(bool value) {
    beforeValue();
    out_ += value ? "true" : "false";
    return *this;
}

JsonWriter& JsonWriter::null() {
    beforeValue();
    out_ += "null";
    return *this;
}

const std::string& JsonWriter::text() const {
    return out_;
}

void JsonWriter::beforeValue() {
    if (isArray_.empty() || !isArray_.back()) {
        return;
    }
    if (hasMember_.back()) {
        out_ += ',';
    }
    hasMember_.back() = true;
}

void JsonWriter::quoted(std::string_view value) {
    out_ += '"';
    for (const char c : value) {
        const auto byte = static_cast<unsigned char>(c);
        if (c == '"' || c == '\\') {
            out_ += '\\';
            out_ += c;
        } else if (byte < 0x20) {
            char escaped[7];
            std::snprintf(escaped, sizeof(escaped), "\\u%04x", byte);
            out_ += escaped;
        } else {
            out_ += c;
        }
    }
    out_ += '"';
}

}  // namespace http
