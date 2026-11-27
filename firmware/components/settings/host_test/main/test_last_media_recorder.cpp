#include <cstdlib>
#include <string>

#include "MemoryLastMediaStore.h"
#include "settings/LastMediaRecorder.h"
#include "unity.h"

using printer::JobError;
using printer::JobState;
using printer::JobStatus;
using printer::Printer;
using printer::PrintRequest;
using settings::LastMedia;
using settings::LastMediaRecorder;

namespace {

PrintRequest tapeRequest(const std::string& media, uint8_t tapeType) {
    PrintRequest request;
    request.printer = Printer::Tape;
    request.media = media;
    request.tapeType = tapeType;
    return request;
}

PrintRequest labelRequest(const std::string& media) {
    PrintRequest request;
    request.printer = Printer::Label;
    request.media = media;
    return request;
}

JobStatus ended(Printer printer, JobState state, uint8_t copies, uint8_t copiesSent) {
    const JobError error = state == JobState::Failed ? JobError::PaperOut : JobError::None;
    return JobStatus{"b7f2-1", printer, "", state, copies, copiesSent, error};
}

void assertPrinter(Printer expected, std::optional<Printer> actual) {
    TEST_ASSERT_TRUE_MESSAGE(actual.has_value(), "no latest printer");
    TEST_ASSERT_EQUAL_INT(static_cast<int>(expected), static_cast<int>(*actual));
}

}  // namespace

void test_nothing_is_recorded_before_the_first_print() {
    MemoryLastMediaStore store;
    const LastMediaRecorder recorder(store);

    TEST_ASSERT_FALSE(recorder.current().label.has_value());
    TEST_ASSERT_FALSE(recorder.current().tape.has_value());
    TEST_ASSERT_FALSE(recorder.current().latest.has_value());
}

void test_a_done_tape_job_records_its_media_and_tape_type_and_is_latest() {
    MemoryLastMediaStore store;
    LastMediaRecorder recorder(store);

    recorder.onJobEnded(ended(Printer::Tape, JobState::Done, 2, 2), tapeRequest("tape-12", 3));

    TEST_ASSERT_TRUE(recorder.current().tape.has_value());
    TEST_ASSERT_EQUAL_STRING("tape-12", recorder.current().tape->media.c_str());
    TEST_ASSERT_EQUAL_UINT8(3, recorder.current().tape->tapeType);
    assertPrinter(Printer::Tape, recorder.current().latest);
    TEST_ASSERT_EQUAL_INT(1, store.saves);
    TEST_ASSERT_EQUAL_STRING("tape-12", store.stored.tape->media.c_str());
}

void test_a_label_job_keeps_the_tape_entry_and_becomes_latest() {
    MemoryLastMediaStore store;
    LastMediaRecorder recorder(store);
    recorder.onJobEnded(ended(Printer::Tape, JobState::Done, 1, 1), tapeRequest("tape-12", 0));

    recorder.onJobEnded(ended(Printer::Label, JobState::Done, 1, 1), labelRequest("paper-28x89"));

    TEST_ASSERT_EQUAL_STRING("paper-28x89", recorder.current().label->c_str());
    TEST_ASSERT_EQUAL_STRING("tape-12", recorder.current().tape->media.c_str());
    assertPrinter(Printer::Label, recorder.current().latest);
    assertPrinter(Printer::Label, store.stored.latest);
}

void test_a_cancelled_or_failed_job_after_one_copy_counts() {
    MemoryLastMediaStore store;
    LastMediaRecorder recorder(store);

    recorder.onJobEnded(ended(Printer::Tape, JobState::Cancelled, 5, 1), tapeRequest("tape-9", 0));
    recorder.onJobEnded(ended(Printer::Label, JobState::Failed, 5, 2), labelRequest("paper-36x89"));

    TEST_ASSERT_EQUAL_STRING("tape-9", recorder.current().tape->media.c_str());
    TEST_ASSERT_EQUAL_STRING("paper-36x89", recorder.current().label->c_str());
    TEST_ASSERT_EQUAL_INT(2, store.saves);
}

void test_a_job_that_never_sent_a_copy_records_nothing() {
    MemoryLastMediaStore store;
    LastMediaRecorder recorder(store);
    recorder.onJobEnded(ended(Printer::Tape, JobState::Done, 1, 1), tapeRequest("tape-12", 0));

    recorder.onJobEnded(ended(Printer::Tape, JobState::Cancelled, 2, 0), tapeRequest("tape-24", 4));
    recorder.onJobEnded(ended(Printer::Label, JobState::Failed, 1, 0), labelRequest("paper-28x89"));

    TEST_ASSERT_EQUAL_STRING("tape-12", recorder.current().tape->media.c_str());
    TEST_ASSERT_FALSE(recorder.current().label.has_value());
    assertPrinter(Printer::Tape, recorder.current().latest);
    TEST_ASSERT_EQUAL_INT(1, store.saves);
}

void test_the_stored_value_is_loaded_at_start() {
    MemoryLastMediaStore store;
    store.stored.label = "paper-54x101";
    store.stored.latest = Printer::Label;

    const LastMediaRecorder recorder(store);

    TEST_ASSERT_EQUAL_STRING("paper-54x101", recorder.current().label->c_str());
    assertPrinter(Printer::Label, recorder.current().latest);
}

extern "C" void app_main(void) {
    UNITY_BEGIN();
    RUN_TEST(test_nothing_is_recorded_before_the_first_print);
    RUN_TEST(test_a_done_tape_job_records_its_media_and_tape_type_and_is_latest);
    RUN_TEST(test_a_label_job_keeps_the_tape_entry_and_becomes_latest);
    RUN_TEST(test_a_cancelled_or_failed_job_after_one_copy_counts);
    RUN_TEST(test_a_job_that_never_sent_a_copy_records_nothing);
    RUN_TEST(test_the_stored_value_is_loaded_at_start);
    std::exit(UNITY_END());
}
