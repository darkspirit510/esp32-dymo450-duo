#pragma once

#include <cstdint>

#include "printer/Clock.h"

/// A clock the test moves by hand.
class ManualClock : public printer::Clock {
public:
    int64_t nowMs() const override {
        return now_;
    }

    void advance(int64_t ms) {
        now_ += ms;
    }

private:
    int64_t now_ = 100000;
};
