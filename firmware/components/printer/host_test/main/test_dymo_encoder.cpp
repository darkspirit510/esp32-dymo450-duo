#include <cstddef>
#include <cstdint>
#include <utility>
#include <vector>

#include "printer/DymoEncoder.h"
#include "unity.h"

using printer::DymoEncoder;
using printer::Printer;
using printer::PrintRequest;
using printer::RowOrder;

namespace {

void assertBytes(const std::vector<uint8_t>& expected, const std::vector<uint8_t>& actual) {
    TEST_ASSERT_EQUAL_size_t(expected.size(), actual.size());
    TEST_ASSERT_EQUAL_HEX8_ARRAY(expected.data(), actual.data(), expected.size());
}

void test_reset_is_esc_at() {
    std::vector<uint8_t> out;
    DymoEncoder::reset(out);
    assertBytes({0x1b, 0x40}, out);
}

void test_bytes_per_line_is_esc_d() {
    std::vector<uint8_t> out;
    DymoEncoder::bytesPerLine(out, 84);
    assertBytes({0x1b, 0x44, 0x54}, out);
}

void test_dot_tab_is_esc_b() {
    std::vector<uint8_t> out;
    DymoEncoder::dotTab(out, 4);
    assertBytes({0x1b, 0x42, 0x04}, out);
}

void test_label_length_is_esc_l_msb_first() {
    std::vector<uint8_t> out;
    DymoEncoder::labelLength(out, 3058);
    assertBytes({0x1b, 0x4c, 0x0b, 0xf2}, out);
}

void test_tape_type_is_esc_c() {
    std::vector<uint8_t> out;
    DymoEncoder::tapeType(out, 7);
    assertBytes({0x1b, 0x43, 0x07}, out);
}

void test_form_feed_and_cut_are_esc_e() {
    std::vector<uint8_t> feed;
    DymoEncoder::formFeed(feed);
    std::vector<uint8_t> cut;
    DymoEncoder::cut(cut);
    assertBytes({0x1b, 0x45}, feed);
    assertBytes({0x1b, 0x45}, cut);
}

void test_a_row_is_syn_then_its_bytes() {
    const DymoEncoder encoder(RowOrder::AsSent, RowOrder::AsSent);
    std::vector<uint8_t> out;
    const uint8_t row[] = {0xc0, 0x00, 0x01};
    encoder.row(out, Printer::Label, row);
    assertBytes({0x16, 0xc0, 0x00, 0x01}, out);
}

void test_a_mirrored_printer_gets_each_row_reversed_dot_for_dot() {
    const DymoEncoder encoder(RowOrder::Mirrored, RowOrder::AsSent);
    const uint8_t row[] = {0xc0, 0x00, 0x01};

    std::vector<uint8_t> label;
    encoder.row(label, Printer::Label, row);
    std::vector<uint8_t> tape;
    encoder.row(tape, Printer::Tape, row);

    assertBytes({0x16, 0x80, 0x00, 0x03}, label);
    assertBytes({0x16, 0xc0, 0x00, 0x01}, tape);
}

void test_a_tiny_tape_job_is_one_cut_copy_centred_on_the_head() {
    PrintRequest request;
    request.printer = Printer::Tape;
    request.media = "tape-12";
    request.bytesPerRow = 2;
    request.rows = 2;
    request.tapeType = 1;
    request.raster = {0xaa, 0x55, 0x0f, 0xf0};

    const auto bytes = DymoEncoder(RowOrder::AsSent, RowOrder::AsSent).encodeCopy(request);

    assertBytes(
        {
            0x1b, 0x40,        // ESC @ reset
            0x1b, 0x43, 0x01,  // ESC C tape type 1
            0x1b, 0x42, 0x07,  // ESC B dot tab: (16 - 2) / 2 bytes
            0x1b, 0x44, 0x02,  // ESC D 2 bytes per row
            0x16, 0xaa, 0x55,  // row 0
            0x16, 0x0f, 0xf0,  // row 1
            0x1b, 0x45,        // ESC E cut
        },
        bytes
    );
}

void test_a_tiny_label_job_is_one_fed_copy() {
    PrintRequest request;
    request.printer = Printer::Label;
    request.media = "paper-28x89";
    request.bytesPerRow = 3;
    request.rows = 2;
    request.pageLength = 300;
    request.raster = {0x80, 0x00, 0x01, 0xff, 0x00, 0xff};

    const auto bytes = DymoEncoder(RowOrder::AsSent, RowOrder::AsSent).encodeCopy(request);

    assertBytes(
        {
            0x1b, 0x40,              // ESC @ reset
            0x1b, 0x44, 0x03,        // ESC D 3 bytes per row
            0x1b, 0x4c, 0x01, 0x2c,  // ESC L 300 lines
            0x16, 0x80, 0x00, 0x01,  // row 0
            0x16, 0xff, 0x00, 0xff,  // row 1
            0x1b, 0x45,              // ESC E form feed
        },
        bytes
    );
}

void test_no_copy_starts_with_the_resync_burst() {
    PrintRequest request;
    request.printer = Printer::Label;
    request.bytesPerRow = 1;
    request.rows = 1;
    request.pageLength = 10;
    request.raster = {0x00};

    const auto bytes = DymoEncoder().encodeCopy(request);

    TEST_ASSERT_GREATER_OR_EQUAL_size_t(2, bytes.size());
    TEST_ASSERT_EQUAL_HEX8(0x1b, bytes[0]);
    TEST_ASSERT_EQUAL_HEX8(0x40, bytes[1]);
}

void test_a_full_width_tape_row_needs_no_dot_tab_offset() {
    PrintRequest request;
    request.printer = Printer::Tape;
    request.bytesPerRow = 16;
    request.rows = 1;
    request.raster.assign(16, 0xff);

    const auto bytes = DymoEncoder().encodeCopy(request);

    TEST_ASSERT_GREATER_OR_EQUAL_size_t(8, bytes.size());
    assertBytes({0x1b, 0x42, 0x00}, std::vector<uint8_t>(bytes.begin() + 5, bytes.begin() + 8));
}

PrintRequest tapeRows(std::vector<uint8_t> raster) {
    PrintRequest request;
    request.printer = Printer::Tape;
    request.media = "tape-12";
    request.bytesPerRow = 1;
    request.rows = static_cast<uint32_t>(raster.size());
    request.raster = std::move(raster);
    return request;
}

/// The row bytes of one copy, without the SYN prefixes, the header and the trailing cut.
std::vector<uint8_t> rowsOf(const std::vector<uint8_t>& copy, size_t headerBytes, size_t bytesPerRow) {
    std::vector<uint8_t> rows;
    for (size_t at = headerBytes; at + 2 < copy.size(); at += 1 + bytesPerRow) {
        rows.insert(rows.end(), copy.begin() + static_cast<std::ptrdiff_t>(at + 1),
                    copy.begin() + static_cast<std::ptrdiff_t>(at + 1 + bytesPerRow));
    }
    return rows;
}

constexpr size_t kTapeHeaderBytes = 11;  // ESC @, ESC C n, ESC B n, ESC D n

void test_a_tape_copy_moves_its_blank_lead_to_the_end() {
    const DymoEncoder encoder(RowOrder::AsSent, RowOrder::AsSent, 2);

    const auto bytes = encoder.encodeCopy(tapeRows({0x00, 0x00, 0x00, 0xff, 0x00}));

    assertBytes({0x00, 0xff, 0x00, 0x00, 0x00}, rowsOf(bytes, kTapeHeaderBytes, 1));
}

void test_the_tape_shift_never_drops_ink() {
    const DymoEncoder encoder(RowOrder::AsSent, RowOrder::AsSent, 3);

    const auto bytes = encoder.encodeCopy(tapeRows({0x00, 0x81, 0x00}));

    assertBytes({0x81, 0x00, 0x00}, rowsOf(bytes, kTapeHeaderBytes, 1));
}

void test_a_label_copy_is_never_shifted() {
    PrintRequest request;
    request.printer = Printer::Label;
    request.media = "paper-28x89";
    request.bytesPerRow = 1;
    request.rows = 3;
    request.pageLength = 300;
    request.raster = {0x00, 0x00, 0xff};

    const auto bytes = DymoEncoder(RowOrder::AsSent, RowOrder::AsSent, 2).encodeCopy(request);

    assertBytes({0x00, 0x00, 0xff}, rowsOf(bytes, 9, 1));
}

void test_the_tape_lead_shift_is_the_measured_7_mm() {
    // The real 450 Duo printed a tape's content about 7.1 mm further along than sent: 50 rows at 180 dpi.
    TEST_ASSERT_EQUAL_UINT32(50, DymoEncoder::kTapeLeadShiftRows);
}

}  // namespace

void runDymoEncoderTests() {
    RUN_TEST(test_a_tape_copy_moves_its_blank_lead_to_the_end);
    RUN_TEST(test_the_tape_shift_never_drops_ink);
    RUN_TEST(test_a_label_copy_is_never_shifted);
    RUN_TEST(test_the_tape_lead_shift_is_the_measured_7_mm);
    RUN_TEST(test_reset_is_esc_at);
    RUN_TEST(test_bytes_per_line_is_esc_d);
    RUN_TEST(test_dot_tab_is_esc_b);
    RUN_TEST(test_label_length_is_esc_l_msb_first);
    RUN_TEST(test_tape_type_is_esc_c);
    RUN_TEST(test_form_feed_and_cut_are_esc_e);
    RUN_TEST(test_a_row_is_syn_then_its_bytes);
    RUN_TEST(test_a_mirrored_printer_gets_each_row_reversed_dot_for_dot);
    RUN_TEST(test_a_tiny_tape_job_is_one_cut_copy_centred_on_the_head);
    RUN_TEST(test_a_tiny_label_job_is_one_fed_copy);
    RUN_TEST(test_no_copy_starts_with_the_resync_burst);
    RUN_TEST(test_a_full_width_tape_row_needs_no_dot_tab_offset);
}
