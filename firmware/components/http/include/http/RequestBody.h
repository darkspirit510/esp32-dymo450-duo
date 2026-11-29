#pragma once

#include <cstddef>
#include <cstdint>
#include <optional>
#include <span>

#include "http/BodyReader.h"
#include "http/JsonFields.h"

namespace http {

/// Reading request bodies, shared by the APIs.
class RequestBody {
public:
    /// Far more than any setting body needs; a longer one is refused unread.
    static constexpr size_t kMaxSettingBody = 512;

    /// Fills `into` from the body; false if it ended or broke off first.
    static bool readAll(BodyReader& body, std::span<uint8_t> into);
    /// A setting PUT's body as one flat JSON object; nothing if it is too long, cut short or malformed.
    static std::optional<JsonFields> setting(size_t contentLength, BodyReader& body);
};

}  // namespace http
