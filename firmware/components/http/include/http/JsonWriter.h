#pragma once

#include <cstdint>
#include <string>
#include <string_view>
#include <vector>

namespace http {

/// Writes compact JSON in order, placing the commas. Strings are escaped; other bytes (UTF-8) pass through.
class JsonWriter {
public:
    JsonWriter& beginObject();
    JsonWriter& endObject();
    JsonWriter& key(std::string_view name);
    JsonWriter& string(std::string_view value);
    JsonWriter& number(int64_t value);
    JsonWriter& boolean(bool value);
    JsonWriter& null();

    /// The text written so far.
    const std::string& text() const;

private:
    void quoted(std::string_view value);

    std::string out_;
    /// Per open object: whether it has a member yet.
    std::vector<bool> hasMember_;
};

}  // namespace http
