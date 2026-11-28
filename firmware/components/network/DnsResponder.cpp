#include "network/DnsResponder.h"

namespace network {

namespace {

constexpr size_t kHeaderBytes = 12;
constexpr uint8_t kQueryResponseBit = 0x80;
constexpr uint8_t kOpcodeMask = 0x78;
constexpr uint8_t kAuthoritativeBit = 0x04;
constexpr uint8_t kRecursionDesiredBit = 0x01;
constexpr uint8_t kMaxLabel = 63;
constexpr uint16_t kTypeA = 1;
constexpr uint16_t kTypeAny = 255;
constexpr uint16_t kClassIn = 1;
constexpr uint8_t kTtlSeconds = 60;

uint16_t read16(std::span<const uint8_t> bytes, size_t at) {
    return static_cast<uint16_t>(bytes[at] << 8 | bytes[at + 1]);
}

/// Where the question's type starts, past its name; nothing if the name runs off the packet or is compressed.
std::optional<size_t> endOfName(std::span<const uint8_t> query) {
    size_t at = kHeaderBytes;
    while (at < query.size()) {
        const uint8_t length = query[at];
        if (length == 0) {
            return at + 1;
        }
        if (length > kMaxLabel) {
            return std::nullopt;
        }
        at += 1 + length;
    }
    return std::nullopt;
}

}  // namespace

std::optional<std::vector<uint8_t>> DnsResponder::answer(std::span<const uint8_t> query,
                                                         const std::array<uint8_t, 4>& address) {
    if (query.size() < kHeaderBytes) {
        return std::nullopt;
    }
    if ((query[2] & (kQueryResponseBit | kOpcodeMask)) != 0 || read16(query, 4) != 1) {
        return std::nullopt;
    }
    const auto typeAt = endOfName(query);
    if (!typeAt || *typeAt + 4 > query.size()) {
        return std::nullopt;
    }
    const size_t questionEnd = *typeAt + 4;
    const uint16_t type = read16(query, *typeAt);
    const uint16_t queryClass = read16(query, *typeAt + 2);
    const bool answered = (type == kTypeA || type == kTypeAny) && queryClass == kClassIn;

    std::vector<uint8_t> reply(query.begin(), query.begin() + static_cast<std::ptrdiff_t>(questionEnd));
    reply[2] = kQueryResponseBit | kAuthoritativeBit | (query[2] & kRecursionDesiredBit);
    reply[3] = 0;
    // One question, one answer or none, no authority or additional records (the query's EDNS record is dropped).
    reply[6] = 0;
    reply[7] = answered ? 1 : 0;
    reply[8] = 0;
    reply[9] = 0;
    reply[10] = 0;
    reply[11] = 0;
    if (answered) {
        const uint8_t record[] = {0xc0, kHeaderBytes, 0, kTypeA, 0, kClassIn, 0, 0, 0, kTtlSeconds, 0, 4};
        reply.insert(reply.end(), std::begin(record), std::end(record));
        reply.insert(reply.end(), address.begin(), address.end());
    }
    return reply;
}

}  // namespace network
