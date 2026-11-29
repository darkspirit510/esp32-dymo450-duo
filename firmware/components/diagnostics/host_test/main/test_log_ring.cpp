#include <cstdint>
#include <string>
#include <vector>

#include "diagnostics/LogRing.h"
#include "unity.h"

using diagnostics::LogEntry;
using diagnostics::LogLevel;
using diagnostics::LogRing;

namespace {

/// What one read handed out, copied, since the entry views only live during the visit.
struct Seen {
    uint32_t seq;
    int64_t uptimeMs;
    LogLevel level;
    std::string tag;
    std::string msg;
};

std::vector<Seen> readAfter(const LogRing& ring, uint32_t after, diagnostics::LogPage* page = nullptr) {
    std::vector<Seen> seen;
    const auto read = ring.readAfter(after, [&](const LogEntry& entry) {
        seen.push_back({entry.seq, entry.uptimeMs, entry.level, std::string(entry.tag), std::string(entry.msg)});
    });
    if (page != nullptr) {
        *page = read;
    }
    return seen;
}

}  // namespace

void test_an_empty_ring_reads_nothing_with_next_zero() {
    std::vector<uint8_t> storage(1024);
    LogRing ring(storage);
    diagnostics::LogPage page{};

    TEST_ASSERT_EQUAL_size_t(0, readAfter(ring, 0, &page).size());
    TEST_ASSERT_EQUAL_UINT32(0, page.next);
    TEST_ASSERT_EQUAL_UINT32(0, page.dropped);
}

void test_entries_come_back_in_order_with_their_sequence_numbers_from_one() {
    std::vector<uint8_t> storage(1024);
    LogRing ring(storage);
    ring.append(100, LogLevel::Info, "main", "booted");
    ring.append(250, LogLevel::Warn, "job", "paper-out");
    diagnostics::LogPage page{};

    const auto seen = readAfter(ring, 0, &page);

    TEST_ASSERT_EQUAL_size_t(2, seen.size());
    TEST_ASSERT_EQUAL_UINT32(1, seen[0].seq);
    TEST_ASSERT_EQUAL_INT64(100, seen[0].uptimeMs);
    TEST_ASSERT_TRUE(seen[0].level == LogLevel::Info);
    TEST_ASSERT_EQUAL_STRING("main", seen[0].tag.c_str());
    TEST_ASSERT_EQUAL_STRING("booted", seen[0].msg.c_str());
    TEST_ASSERT_EQUAL_UINT32(2, seen[1].seq);
    TEST_ASSERT_TRUE(seen[1].level == LogLevel::Warn);
    TEST_ASSERT_EQUAL_UINT32(2, page.next);
}

void test_only_entries_after_the_given_sequence_number_are_read() {
    std::vector<uint8_t> storage(1024);
    LogRing ring(storage);
    ring.append(1, LogLevel::Info, "a", "one");
    ring.append(2, LogLevel::Info, "a", "two");
    ring.append(3, LogLevel::Info, "a", "three");
    diagnostics::LogPage page{};

    const auto seen = readAfter(ring, 2, &page);

    TEST_ASSERT_EQUAL_size_t(1, seen.size());
    TEST_ASSERT_EQUAL_STRING("three", seen[0].msg.c_str());
    TEST_ASSERT_EQUAL_UINT32(3, page.next);
    TEST_ASSERT_EQUAL_UINT32(0, page.dropped);
    TEST_ASSERT_EQUAL_size_t(0, readAfter(ring, 3).size());
}

void test_the_oldest_entries_are_dropped_first_and_a_reader_behind_them_is_told_how_many() {
    // Each entry is a 16-byte header, a 1-byte tag and a 10-byte message: 27 bytes, so 100 bytes keep 3.
    std::vector<uint8_t> storage(100);
    LogRing ring(storage);
    for (int i = 0; i < 10; i++) {
        ring.append(i, LogLevel::Info, "t", "message-" + std::to_string(i) + "x");
    }
    diagnostics::LogPage page{};

    const auto seen = readAfter(ring, 2, &page);

    TEST_ASSERT_EQUAL_size_t(3, seen.size());
    TEST_ASSERT_EQUAL_UINT32(8, seen[0].seq);
    TEST_ASSERT_EQUAL_STRING("message-7x", seen[0].msg.c_str());
    TEST_ASSERT_EQUAL_STRING("message-9x", seen[2].msg.c_str());
    TEST_ASSERT_EQUAL_UINT32(10, page.next);
    TEST_ASSERT_EQUAL_UINT32(5, page.dropped);
}

void test_entries_that_wrap_around_the_end_of_the_storage_read_back_whole() {
    std::vector<uint8_t> storage(64);
    LogRing ring(storage);
    for (int i = 0; i < 7; i++) {
        ring.append(i, LogLevel::Error, "wrap", std::string(10 + i, static_cast<char>('a' + i)));
    }

    const auto seen = readAfter(ring, 0);

    TEST_ASSERT_EQUAL_size_t(1, seen.size());
    TEST_ASSERT_EQUAL_UINT32(7, seen[0].seq);
    TEST_ASSERT_EQUAL_STRING(std::string(16, 'g').c_str(), seen[0].msg.c_str());
    TEST_ASSERT_EQUAL_STRING("wrap", seen[0].tag.c_str());
}

void test_a_reader_ahead_of_the_ring_reads_nothing_and_drops_nothing() {
    std::vector<uint8_t> storage(1024);
    LogRing ring(storage);
    ring.append(1, LogLevel::Info, "a", "one");
    diagnostics::LogPage page{};

    TEST_ASSERT_EQUAL_size_t(0, readAfter(ring, 500, &page).size());
    TEST_ASSERT_EQUAL_UINT32(1, page.next);
    TEST_ASSERT_EQUAL_UINT32(0, page.dropped);
}

void test_long_tags_and_messages_are_cut_to_fit() {
    std::vector<uint8_t> storage(4096);
    LogRing ring(storage);

    ring.append(1, LogLevel::Info, std::string(100, 't'), std::string(2000, 'm'));
    const auto seen = readAfter(ring, 0);

    TEST_ASSERT_EQUAL_size_t(1, seen.size());
    TEST_ASSERT_EQUAL_size_t(LogRing::kMaxTag, seen[0].tag.size());
    TEST_ASSERT_EQUAL_size_t(LogRing::kMaxMessage, seen[0].msg.size());
}

void runLogRingTests() {
    RUN_TEST(test_an_empty_ring_reads_nothing_with_next_zero);
    RUN_TEST(test_entries_come_back_in_order_with_their_sequence_numbers_from_one);
    RUN_TEST(test_only_entries_after_the_given_sequence_number_are_read);
    RUN_TEST(test_the_oldest_entries_are_dropped_first_and_a_reader_behind_them_is_told_how_many);
    RUN_TEST(test_entries_that_wrap_around_the_end_of_the_storage_read_back_whole);
    RUN_TEST(test_a_reader_ahead_of_the_ring_reads_nothing_and_drops_nothing);
    RUN_TEST(test_long_tags_and_messages_are_cut_to_fit);
}
