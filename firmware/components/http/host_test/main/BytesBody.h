#pragma once

#include <algorithm>
#include <cstdint>
#include <span>
#include <vector>

#include "http/BodyReader.h"

/// A request body from memory, read in pieces like a socket. It can break off part way.
class BytesBody : public http::BodyReader {
public:
    explicit BytesBody(
        std::vector<uint8_t> bytes
    )
        : bytes_(std::move(bytes)) {}

    size_t read(std::span<uint8_t> into) override {
        reads++;
        const size_t end = brokenAfter_ < bytes_.size() ? brokenAfter_ : bytes_.size();
        const size_t count = std::min({into.size(), end - offset_, kPiece});
        std::copy_n(bytes_.begin() + static_cast<std::ptrdiff_t>(offset_), count, into.begin());
        offset_ += count;
        return count;
    }

    /// The connection drops after `bytes` bytes.
    void breakAfter(size_t bytes) {
        brokenAfter_ = bytes;
    }

    int reads = 0;

private:
    static constexpr size_t kPiece = 1000;

    std::vector<uint8_t> bytes_;
    size_t offset_ = 0;
    size_t brokenAfter_ = SIZE_MAX;
};
