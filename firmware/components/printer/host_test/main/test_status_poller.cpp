#include <cstdint>
#include <vector>

#include "PrinterRig.h"
#include "printer/StatusPoller.h"
#include "unity.h"

using printer::Printer;
using printer::PrinterState;
using printer::StatusPoller;

namespace {

constexpr uint8_t kLabelOut = PrinterRig::kLabelOut;
constexpr uint8_t kTapeOut = PrinterRig::kTapeOut;
constexpr uint8_t kTapeIn = 0x85;

void assertState(PrinterState expected, PrinterState actual) {
    TEST_ASSERT_EQUAL_INT(static_cast<int>(expected), static_cast<int>(actual));
}

void test_polls_the_requested_printer_at_once_then_about_every_second() {
    PrinterRig rig;
    rig.poller.request(Printer::Tape);

    rig.tick();
    TEST_ASSERT_EQUAL_size_t(1, rig.fake.statusRequests(kTapeOut));

    rig.run(900);
    TEST_ASSERT_EQUAL_size_t(1, rig.fake.statusRequests(kTapeOut));

    rig.run(100);
    TEST_ASSERT_EQUAL_size_t(2, rig.fake.statusRequests(kTapeOut));

    rig.run(3000);
    TEST_ASSERT_EQUAL_size_t(5, rig.fake.statusRequests(kTapeOut));
    TEST_ASSERT_EQUAL_size_t(0, rig.fake.statusRequests(kLabelOut));
}

void test_tape_with_a_cassette_is_ready_and_the_label_not_checked() {
    PrinterRig rig;
    rig.poller.request(Printer::Tape);

    rig.tick();

    TEST_ASSERT_TRUE(rig.poller.checked() == Printer::Tape);
    assertState(PrinterState::Ready, rig.poller.state(Printer::Tape));
    assertState(PrinterState::NotChecked, rig.poller.state(Printer::Label));
}

void test_a_removed_cassette_shows_as_no_cassette_within_a_second() {
    PrinterRig rig;
    rig.poller.request(Printer::Tape);
    rig.tick();

    rig.fake.removeCassette();
    rig.run(1000);

    assertState(PrinterState::NoCassette, rig.poller.state(Printer::Tape));
    TEST_ASSERT_EQUAL_INT64(rig.clock.nowMs(), rig.poller.reading(Printer::Tape)->atMs);
}

void test_label_paper_out_shows_only_after_a_job_failed_to_feed() {
    PrinterRig rig;
    rig.poller.request(Printer::Label);
    rig.fake.removePaper();
    rig.run(1000);
    assertState(PrinterState::Ready, rig.poller.state(Printer::Label));

    const std::vector<uint8_t> job = {0x1b, 0x40, 0x1b, 0x45};
    rig.session.send(Printer::Label, job);
    rig.run(1000);
    assertState(PrinterState::PaperOut, rig.poller.state(Printer::Label));

    rig.fake.loadPaper();
    rig.run(1000);
    assertState(PrinterState::Ready, rig.poller.state(Printer::Label));
}

void test_a_request_for_the_other_printer_switches_at_once_when_settled() {
    PrinterRig rig;
    rig.poller.request(Printer::Tape);
    rig.run(6000);
    const size_t tapeRequests = rig.fake.statusRequests(kTapeOut);

    rig.poller.request(Printer::Label);
    rig.tick();

    TEST_ASSERT_TRUE(rig.poller.checked() == Printer::Label);
    TEST_ASSERT_EQUAL_size_t(1, rig.fake.statusRequests(kLabelOut));
    assertState(PrinterState::Ready, rig.poller.state(Printer::Label));
    assertState(PrinterState::NotChecked, rig.poller.state(Printer::Tape));
    rig.run(3000);
    TEST_ASSERT_EQUAL_size_t(tapeRequests, rig.fake.statusRequests(kTapeOut));
}

void test_the_first_request_after_boot_switches_at_once() {
    PrinterRig rig;

    rig.poller.request(Printer::Label);
    rig.tick();

    TEST_ASSERT_TRUE(rig.poller.checked() == Printer::Label);
}

void test_stays_on_a_printer_about_five_seconds_before_switching_back() {
    PrinterRig rig;
    rig.poller.request(Printer::Tape);
    rig.run(6000);
    rig.poller.request(Printer::Label);
    rig.tick();

    for (int i = 0; i < 49; i++) {
        rig.poller.request(Printer::Tape);
        rig.run(100);
    }
    TEST_ASSERT_TRUE(rig.poller.checked() == Printer::Label);

    rig.poller.request(Printer::Tape);
    rig.run(100);
    TEST_ASSERT_TRUE(rig.poller.checked() == Printer::Tape);
}

void test_two_devices_asking_for_different_printers_alternate() {
    PrinterRig rig;
    std::vector<Printer> seen;
    for (int second = 0; second < 30; second++) {
        rig.poller.request(Printer::Tape);
        rig.poller.request(Printer::Label);
        rig.run(1000);
        if (seen.empty() || seen.back() != rig.poller.checked()) {
            seen.push_back(rig.poller.checked());
        }
    }

    TEST_ASSERT_GREATER_OR_EQUAL_size_t(5, seen.size());
    TEST_ASSERT_LESS_OR_EQUAL_size_t(7, seen.size());
}

void test_a_pin_holds_the_job_printer_against_requests() {
    PrinterRig rig;
    rig.poller.request(Printer::Label);
    rig.run(6000);

    rig.poller.pin(Printer::Tape);
    rig.tick();
    TEST_ASSERT_TRUE(rig.poller.checked() == Printer::Tape);

    for (int i = 0; i < 100; i++) {
        rig.poller.request(Printer::Label);
        rig.run(100);
    }
    TEST_ASSERT_TRUE(rig.poller.checked() == Printer::Tape);

    rig.poller.unpin();
    rig.poller.request(Printer::Label);
    rig.tick();
    TEST_ASSERT_TRUE(rig.poller.checked() == Printer::Label);
}

void test_no_status_request_goes_out_while_the_job_holds_the_pipe() {
    PrinterRig rig;
    rig.poller.request(Printer::Tape);
    rig.tick();
    rig.fake.removeCassette();
    const std::vector<uint8_t> job = {0x1b, 0x40, 0x1b, 0x45};
    rig.session.send(Printer::Tape, job);
    const size_t before = rig.fake.statusRequests(kTapeOut);

    rig.run(5000);

    TEST_ASSERT_EQUAL_size_t(before, rig.fake.statusRequests(kTapeOut));
    TEST_ASSERT_EQUAL_size_t(job.size(), rig.fake.heldBytes(kTapeOut));
}

void test_nothing_is_checked_while_unplugged() {
    PrinterRig rig;
    rig.poller.request(Printer::Tape);
    rig.tick();

    rig.fake.unplug();
    rig.run(2000);

    assertState(PrinterState::NotChecked, rig.poller.state(Printer::Tape));
    TEST_ASSERT_FALSE(rig.poller.reading(Printer::Tape).has_value());
}

void test_an_unanswered_status_request_is_not_repeated_until_answered() {
    PrinterRig rig;
    rig.fake.holdReplies(kTapeIn);
    rig.poller.request(Printer::Tape);
    rig.tick();

    rig.run(5000);
    TEST_ASSERT_EQUAL_size_t(1, rig.fake.statusRequests(kTapeOut));
    assertState(PrinterState::NotChecked, rig.poller.state(Printer::Tape));

    rig.fake.releaseReplies(kTapeIn);
    rig.tick();
    assertState(PrinterState::Ready, rig.poller.state(Printer::Tape));
    TEST_ASSERT_EQUAL_size_t(2, rig.fake.statusRequests(kTapeOut));

    rig.run(1000);
    TEST_ASSERT_EQUAL_size_t(3, rig.fake.statusRequests(kTapeOut));
}

void test_an_unanswered_status_request_is_repeated_after_fifteen_seconds() {
    PrinterRig rig;
    rig.fake.holdReplies(kTapeIn);
    rig.poller.request(Printer::Tape);
    rig.tick();

    rig.run(StatusPoller::kUnansweredRetryMs - 100);
    TEST_ASSERT_EQUAL_size_t(1, rig.fake.statusRequests(kTapeOut));

    rig.run(100);
    TEST_ASSERT_EQUAL_size_t(2, rig.fake.statusRequests(kTapeOut));
}

void test_a_switch_does_not_wait_for_the_other_printers_answer() {
    PrinterRig rig;
    rig.fake.holdReplies(kTapeIn);
    rig.poller.request(Printer::Tape);
    rig.run(6000);

    rig.poller.request(Printer::Label);
    rig.tick();

    TEST_ASSERT_EQUAL_size_t(1, rig.fake.statusRequests(kLabelOut));
    assertState(PrinterState::Ready, rig.poller.state(Printer::Label));
}

void test_switching_back_asks_at_once_although_an_older_request_went_unanswered() {
    PrinterRig rig;
    rig.fake.holdReplies(kTapeIn);
    rig.poller.request(Printer::Tape);
    rig.run(6000);
    rig.poller.request(Printer::Label);
    rig.run(6000);

    rig.poller.request(Printer::Tape);
    rig.tick();
    TEST_ASSERT_EQUAL_size_t(2, rig.fake.statusRequests(kTapeOut));

    rig.run(3000);
    TEST_ASSERT_EQUAL_size_t(2, rig.fake.statusRequests(kTapeOut));
}

}  // namespace

void runStatusPollerTests() {
    RUN_TEST(test_polls_the_requested_printer_at_once_then_about_every_second);
    RUN_TEST(test_tape_with_a_cassette_is_ready_and_the_label_not_checked);
    RUN_TEST(test_a_removed_cassette_shows_as_no_cassette_within_a_second);
    RUN_TEST(test_label_paper_out_shows_only_after_a_job_failed_to_feed);
    RUN_TEST(test_a_request_for_the_other_printer_switches_at_once_when_settled);
    RUN_TEST(test_the_first_request_after_boot_switches_at_once);
    RUN_TEST(test_stays_on_a_printer_about_five_seconds_before_switching_back);
    RUN_TEST(test_two_devices_asking_for_different_printers_alternate);
    RUN_TEST(test_a_pin_holds_the_job_printer_against_requests);
    RUN_TEST(test_no_status_request_goes_out_while_the_job_holds_the_pipe);
    RUN_TEST(test_nothing_is_checked_while_unplugged);
    RUN_TEST(test_an_unanswered_status_request_is_not_repeated_until_answered);
    RUN_TEST(test_an_unanswered_status_request_is_repeated_after_fifteen_seconds);
    RUN_TEST(test_a_switch_does_not_wait_for_the_other_printers_answer);
    RUN_TEST(test_switching_back_asks_at_once_although_an_older_request_went_unanswered);
}
