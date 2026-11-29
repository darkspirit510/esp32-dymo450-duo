#pragma once

#include <cstdint>
#include <string>
#include <string_view>
#include <vector>

namespace http {

/// Writes compact JSON objects and arrays in order, placing the commas. Strings are escaped; other bytes (UTF-8) pass through.
class JsonWriter {
public:
    JsonWriter& beginObject();
    JsonWriter& endObject();
    JsonWriter& beginArray();
    JsonWriter& endArray();
    JsonWriter& key(std::string_view name);
    JsonWriter& string(std::string_view value);
    JsonWriter& number(int64_t value);
    JsonWriter& boolean(bool value);
    JsonWriter& null();

    /// The text written so far.
    const std::string& text() const;

private:
    void quoted(std::string_view value);
    /// Places the comma before a value inside an array.
    void beforeValue();

    std::string out_;
    /// Per open object or array: whether it has a member yet.
    std::vector<bool> hasMember_;
    /// Per open object or array: whether it is an array.
    std::vector<bool> isArray_;
};

}  // namespace http
