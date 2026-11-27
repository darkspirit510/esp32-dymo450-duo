#include <cstdint>
#include <string>
#include <vector>

#include "FakePrinter.h"
#include "RecordingListener.h"
#include "printer/PrinterSession.h"
#include "unity.h"

using printer::Printer;
using printer::PrinterSession;

namespace {

constexpr uint8_t kLabelIn = 0x82;
constexpr uint8_t kLabelOut = 0x02;
constexpr uint8_t kTapeIn = 0x85;
constexpr uint8_t kTapeOut = 0x05;

const std::vector<uint8_t> kStatusRequest = {0x1b, 0x41};

void assertBytes(const std::vector<uint8_t>& expected, const std::vector<uint8_t>& actual) {
    TEST_ASSERT_EQUAL_size_t(expected.size(), actual.size());
    if (!expected.empty()) {
        TEST_ASSERT_EQUAL_HEX8_ARRAY(expected.data(), actual.data(), expected.size());
    }
}

void test_attach_clears_all_four_halts_before_any_bulk_traffic() {
    FakePrinter fake(FakePrinter::duo450Descriptor());
    PrinterSession session(fake);
    fake.plugIn();
    fake.deliver();

    const auto& submissions = fake.submissions();
    TEST_ASSERT_EQUAL_size_t(6, submissions.size());
    std::vector<std::string> halts(submissions.begin(), submissions.begin() + 4);
    for (const char* expected : {"halt 82", "halt 02", "halt 85", "halt 05"}) {
        bool found = false;
        for (const auto& halt : halts) {
            if (halt == expected) {
                found = true;
            }
        }
        TEST_ASSERT_TRUE_MESSAGE(found, expected);
    }
    TEST_ASSERT_EQUAL_STRING("in 82", submissions[4].c_str());
    TEST_ASSERT_EQUAL_STRING("in 85", submissions[5].c_str());
}

void test_attach_leaves_one_in_transfer_pending_per_printer_and_connects() {
    FakePrinter fake(FakePrinter::duo450Descriptor());
    PrinterSession session(fake);
    RecordingListener listener;
    session.setSessionListener(&listener);
    fake.plugIn();
    fake.deliver();

    TEST_ASSERT_TRUE(session.connected());
    TEST_ASSERT_TRUE(fake.inPending(kLabelIn));
    TEST_ASSERT_TRUE(fake.inPending(kTapeIn));
    TEST_ASSERT_EQUAL_size_t(1, listener.connectionChanges.size());
    TEST_ASSERT_TRUE(listener.connectionChanges[0]);
}

void test_status_reply_is_reported_and_the_in_transfer_resubmitted() {
    FakePrinter fake(FakePrinter::duo450Descriptor());
    PrinterSession session(fake);
    RecordingListener listener;
    session.setStatusListener(&listener);
    fake.plugIn();
    fake.deliver();

    TEST_ASSERT_TRUE(session.requestStatus(Printer::Tape));
    fake.deliver();

    assertBytes(kStatusRequest, fake.outBytes(kTapeOut));
    TEST_ASSERT_EQUAL_size_t(1, listener.statusBytes.size());
    TEST_ASSERT_TRUE(listener.statusBytes[0].first == Printer::Tape);
    TEST_ASSERT_EQUAL_HEX8(0xc0, listener.statusBytes[0].second);
    TEST_ASSERT_TRUE(fake.inPending(kTapeIn));
    TEST_ASSERT_EQUAL_INT(0, fake.doubleInSubmits());
}

void test_many_status_replies_keep_exactly_one_in_pending() {
    FakePrinter fake(FakePrinter::duo450Descriptor());
    PrinterSession session(fake);
    RecordingListener listener;
    session.setStatusListener(&listener);
    fake.plugIn();
    fake.deliver();

    for (int i = 0; i < 20; i++) {
        TEST_ASSERT_TRUE(session.requestStatus(Printer::Label));
        fake.deliver();
    }

    TEST_ASSERT_EQUAL_size_t(20, listener.statusBytes.size());
    TEST_ASSERT_EQUAL_HEX8(0x03, listener.statusBytes[19].second);
    TEST_ASSERT_TRUE(fake.inPending(kLabelIn));
    TEST_ASSERT_EQUAL_INT(0, fake.doubleInSubmits());
}

void test_send_splits_bytes_into_transfer_sized_pieces_in_order() {
    FakePrinter fake(FakePrinter::duo450Descriptor());
    fake.setMaxOutTransfer(4);
    PrinterSession session(fake);
    RecordingListener listener;
    session.setSessionListener(&listener);
    fake.plugIn();
    fake.deliver();
    const std::vector<uint8_t> job = {1, 2, 3, 4, 5, 6, 7, 8, 9, 10};

    TEST_ASSERT_TRUE(session.send(Printer::Label, job));
    fake.deliver();

    assertBytes(job, fake.outBytes(kLabelOut));
    TEST_ASSERT_EQUAL_size_t(1, listener.sendsDone.size());
    TEST_ASSERT_TRUE(listener.sendsDone[0].first == Printer::Label);
    TEST_ASSERT_TRUE(listener.sendsDone[0].second);
    TEST_ASSERT_TRUE(session.outIdle(Printer::Label));
}

void test_a_busy_out_pipe_refuses_status_requests_and_other_sends() {
    FakePrinter fake(FakePrinter::duo450Descriptor());
    PrinterSession session(fake);
    fake.plugIn();
    fake.deliver();
    fake.removeCassette();
    const std::vector<uint8_t> job = {0x1b, 0x40, 0x00};

    TEST_ASSERT_TRUE(session.send(Printer::Tape, job));
    fake.deliver();

    TEST_ASSERT_FALSE(session.outIdle(Printer::Tape));
    TEST_ASSERT_FALSE(session.requestStatus(Printer::Tape));
    TEST_ASSERT_FALSE(session.send(Printer::Tape, job));
    TEST_ASSERT_TRUE(session.requestStatus(Printer::Label));
    TEST_ASSERT_EQUAL_size_t(job.size(), fake.heldBytes(kTapeOut));
}

void test_a_held_tape_job_goes_out_once_the_cassette_is_back() {
    FakePrinter fake(FakePrinter::duo450Descriptor());
    PrinterSession session(fake);
    RecordingListener listener;
    session.setSessionListener(&listener);
    fake.plugIn();
    fake.deliver();
    fake.removeCassette();
    const std::vector<uint8_t> job = {0x1b, 0x40, 0x00};
    session.send(Printer::Tape, job);
    fake.deliver();
    TEST_ASSERT_EQUAL_size_t(0, listener.sendsDone.size());

    fake.insertCassette();
    fake.deliver();

    assertBytes(job, fake.jobBytes(kTapeOut));
    TEST_ASSERT_EQUAL_size_t(1, listener.sendsDone.size());
}

void test_nothing_is_sent_while_disconnected() {
    FakePrinter fake(FakePrinter::duo450Descriptor());
    PrinterSession session(fake);
    const std::vector<uint8_t> job = {0x1b, 0x40};

    TEST_ASSERT_FALSE(session.connected());
    TEST_ASSERT_FALSE(session.requestStatus(Printer::Tape));
    TEST_ASSERT_FALSE(session.send(Printer::Tape, job));
}

void test_unplugging_disconnects_and_tells_the_listener() {
    FakePrinter fake(FakePrinter::duo450Descriptor());
    PrinterSession session(fake);
    RecordingListener listener;
    session.setSessionListener(&listener);
    fake.plugIn();
    fake.deliver();

    fake.unplug();
    fake.deliver();

    TEST_ASSERT_FALSE(session.connected());
    TEST_ASSERT_EQUAL_size_t(2, listener.connectionChanges.size());
    TEST_ASSERT_FALSE(listener.connectionChanges[1]);
    TEST_ASSERT_TRUE(session.outIdle(Printer::Tape));
}

void test_replugging_attaches_again() {
    FakePrinter fake(FakePrinter::duo450Descriptor());
    PrinterSession session(fake);
    fake.plugIn();
    fake.deliver();
    fake.unplug();
    fake.deliver();

    fake.plugIn();
    fake.deliver();

    TEST_ASSERT_TRUE(session.connected());
    TEST_ASSERT_TRUE(fake.inPending(kLabelIn));
    TEST_ASSERT_TRUE(fake.inPending(kTapeIn));
    TEST_ASSERT_EQUAL_INT(0, fake.doubleInSubmits());
}

void test_endpoints_come_from_the_descriptor() {
    std::vector<uint8_t> descriptor = FakePrinter::duo450Descriptor();
    descriptor[20] = 0x81;  // label IN
    descriptor[27] = 0x01;  // label OUT
    descriptor[43] = 0x83;  // tape IN
    descriptor[50] = 0x03;  // tape OUT
    FakePrinter fake(descriptor);
    PrinterSession session(fake);
    RecordingListener listener;
    session.setStatusListener(&listener);
    fake.plugIn();
    fake.deliver();

    session.requestStatus(Printer::Tape);
    fake.deliver();

    TEST_ASSERT_TRUE(fake.inPending(0x81));
    TEST_ASSERT_TRUE(fake.inPending(0x83));
    assertBytes(kStatusRequest, fake.outBytes(0x03));
    TEST_ASSERT_EQUAL_size_t(1, listener.statusBytes.size());
    TEST_ASSERT_TRUE(listener.statusBytes[0].first == Printer::Tape);
}

void test_a_stalled_in_endpoint_ends_the_session_instead_of_going_deaf() {
    FakePrinter fake(FakePrinter::duo450Descriptor());
    PrinterSession session(fake);
    RecordingListener listener;
    session.setSessionListener(&listener);
    fake.plugIn();
    fake.deliver();

    fake.stallIn(kTapeIn);
    fake.deliver();

    TEST_ASSERT_FALSE(session.connected());
    TEST_ASSERT_EQUAL_size_t(2, listener.connectionChanges.size());
    TEST_ASSERT_FALSE(listener.connectionChanges[1]);
}

}  // namespace

void runPrinterSessionTests() {
    RUN_TEST(test_attach_clears_all_four_halts_before_any_bulk_traffic);
    RUN_TEST(test_attach_leaves_one_in_transfer_pending_per_printer_and_connects);
    RUN_TEST(test_status_reply_is_reported_and_the_in_transfer_resubmitted);
    RUN_TEST(test_many_status_replies_keep_exactly_one_in_pending);
    RUN_TEST(test_send_splits_bytes_into_transfer_sized_pieces_in_order);
    RUN_TEST(test_a_busy_out_pipe_refuses_status_requests_and_other_sends);
    RUN_TEST(test_a_held_tape_job_goes_out_once_the_cassette_is_back);
    RUN_TEST(test_nothing_is_sent_while_disconnected);
    RUN_TEST(test_unplugging_disconnects_and_tells_the_listener);
    RUN_TEST(test_replugging_attaches_again);
    RUN_TEST(test_endpoints_come_from_the_descriptor);
    RUN_TEST(test_a_stalled_in_endpoint_ends_the_session_instead_of_going_deaf);
}
