#include "http/RequestBody.h"

#include <string_view>
#include <vector>

namespace http {

bool RequestBody::readAll(BodyReader& body, std::span<uint8_t> into) {
    size_t filled = 0;
    while (filled < into.size()) {
        const size_t count = body.read(into.subspan(filled));
        if (count == 0) {
            return false;
        }
        filled += count;
    }
    return true;
}

std::optional<JsonFields> RequestBody::setting(size_t contentLength, BodyReader& body) {
    if (contentLength > kMaxSettingBody) {
        return std::nullopt;
    }
    std::vector<uint8_t> bytes(contentLength);
    if (!readAll(body, bytes)) {
        return std::nullopt;
    }
    return JsonFields::parse(std::string_view(reinterpret_cast<const char*>(bytes.data()), bytes.size()));
}

}  // namespace http
