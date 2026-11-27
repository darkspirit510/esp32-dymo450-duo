#include "printer/JobIdGenerator.h"

#include <cstdio>

namespace printer {

JobIdGenerator::JobIdGenerator(
    std::string bootId
)
    : bootId_(std::move(bootId)) {}

std::string JobIdGenerator::bootIdFrom(uint32_t random) {
    char text[5];
    std::snprintf(text, sizeof(text), "%04x", static_cast<unsigned>(random & 0xffff));
    return text;
}

const std::string& JobIdGenerator::bootId() const {
    return bootId_;
}

std::string JobIdGenerator::next() {
    count_++;
    return bootId_ + "-" + std::to_string(count_);
}

}  // namespace printer
