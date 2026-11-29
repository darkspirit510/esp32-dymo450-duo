#include "diagnostics/LogRing.h"

#include <algorithm>
#include <cstring>

namespace diagnostics {

LogRing::LogRing(
    std::span<uint8_t> storage
)
    : storage_(storage) {}

void LogRing::append(int64_t uptimeMs, LogLevel level, std::string_view tag, std::string_view msg) {
    tag = tag.substr(0, kMaxTag);
    msg = msg.substr(0, kMaxMessage);
    const size_t size = kHeaderBytes + tag.size() + msg.size();
    if (size > storage_.size()) {
        return;
    }
    while (storage_.size() - used_ < size) {
        dropOldest();
    }
    const Header header{nextSeq_, uptimeMs, static_cast<uint8_t>(level), static_cast<uint8_t>(tag.size()),
                        static_cast<uint16_t>(msg.size())};
    size_t at = (start_ + used_) % storage_.size();
    uint8_t bytes[kHeaderBytes];
    std::memcpy(bytes, &header.seq, 4);
    std::memcpy(bytes + 4, &header.uptimeMs, 8);
    bytes[12] = header.level;
    bytes[13] = header.tagLength;
    std::memcpy(bytes + 14, &header.msgLength, 2);
    write(at, bytes, kHeaderBytes);
    at = (at + kHeaderBytes) % storage_.size();
    write(at, tag.data(), tag.size());
    at = (at + tag.size()) % storage_.size();
    write(at, msg.data(), msg.size());
    used_ += size;
    nextSeq_++;
}

LogPage LogRing::readAfter(uint32_t after, const std::function<void(const LogEntry&)>& visit) const {
    LogPage page;
    page.next = nextSeq_ - 1;
    if (after + 1 < oldestSeq_ && after < page.next) {
        page.dropped = oldestSeq_ - after - 1;
    }
    size_t at = start_;
    for (uint32_t seq = oldestSeq_; seq < nextSeq_; seq++) {
        const Header header = headerAt(at);
        const size_t textAt = (at + kHeaderBytes) % storage_.size();
        if (seq > after) {
            read(textAt, scratch_.data(), header.tagLength + header.msgLength);
            LogEntry entry;
            entry.seq = header.seq;
            entry.uptimeMs = header.uptimeMs;
            entry.level = static_cast<LogLevel>(header.level);
            entry.tag = std::string_view(scratch_.data(), header.tagLength);
            entry.msg = std::string_view(scratch_.data() + header.tagLength, header.msgLength);
            visit(entry);
        }
        at = (at + kHeaderBytes + header.tagLength + header.msgLength) % storage_.size();
    }
    return page;
}

void LogRing::write(size_t at, const void* from, size_t count) {
    const auto* bytes = static_cast<const uint8_t*>(from);
    const size_t first = std::min(count, storage_.size() - at);
    std::memcpy(storage_.data() + at, bytes, first);
    std::memcpy(storage_.data(), bytes + first, count - first);
}

void LogRing::read(size_t at, void* into, size_t count) const {
    auto* bytes = static_cast<uint8_t*>(into);
    const size_t first = std::min(count, storage_.size() - at);
    std::memcpy(bytes, storage_.data() + at, first);
    std::memcpy(bytes + first, storage_.data(), count - first);
}

LogRing::Header LogRing::headerAt(size_t at) const {
    uint8_t bytes[kHeaderBytes];
    read(at, bytes, kHeaderBytes);
    Header header{};
    std::memcpy(&header.seq, bytes, 4);
    std::memcpy(&header.uptimeMs, bytes + 4, 8);
    header.level = bytes[12];
    header.tagLength = bytes[13];
    std::memcpy(&header.msgLength, bytes + 14, 2);
    return header;
}

void LogRing::dropOldest() {
    const Header header = headerAt(start_);
    const size_t size = kHeaderBytes + header.tagLength + header.msgLength;
    start_ = (start_ + size) % storage_.size();
    used_ -= size;
    oldestSeq_++;
}

}  // namespace diagnostics
