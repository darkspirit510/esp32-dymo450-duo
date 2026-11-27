#pragma once

#include <cstdint>
#include <string>

namespace printer {

/// Job IDs `<bootId>-<n>`: a per-boot code and a counter, so a restart never reuses an ID an open page waits on.
class JobIdGenerator {
public:
    explicit JobIdGenerator(
        std::string bootId
    );

    /// Four lowercase hex digits from a random number, e.g. `b7f2`.
    static std::string bootIdFrom(uint32_t random);

    const std::string& bootId() const;
    /// `<bootId>-1`, `<bootId>-2`, …
    std::string next();

private:
    std::string bootId_;
    uint32_t count_ = 0;
};

}  // namespace printer
