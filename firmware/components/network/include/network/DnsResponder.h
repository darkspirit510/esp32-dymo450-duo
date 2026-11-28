#pragma once

#include <array>
#include <cstdint>
#include <optional>
#include <span>
#include <vector>

namespace network {

/// The Setup mode DNS catch-all: every A query, whatever the name, is answered with the access point's
/// address, so a phone joining DYMO-Setup-XXXX finds the portal and shows its captive sheet. Other types get
/// an empty answer, so clients fall back to IPv4.
class DnsResponder {
public:
    /// The reply to one UDP query; nothing for a malformed packet or anything that isn't a standard query.
    static std::optional<std::vector<uint8_t>> answer(std::span<const uint8_t> query,
                                                      const std::array<uint8_t, 4>& address);
};

}  // namespace network
