#pragma once

#include <cstdint>

namespace printer {

/// Monotonic time since boot. Injected so tests drive time instead of sleeping.
class Clock {
public:
    virtual ~Clock() = default;

    virtual int64_t nowMs() const = 0;
};

}  // namespace printer
