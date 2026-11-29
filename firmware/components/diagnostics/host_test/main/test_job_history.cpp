#include <string>

#include "ManualClock.h"
#include "diagnostics/JobHistory.h"
#include "printer/JobStatus.h"
#include "printer/PrintRequest.h"
#include "unity.h"

using diagnostics::JobHistory;

namespace {

printer::JobStatus ended(int n, printer::JobState state) {
    printer::JobStatus status;
    status.id = "b7f2-" + std::to_string(n);
    status.printer = printer::Printer::Tape;
    status.media = "tape-12";
    status.state = state;
    status.copies = 2;
    status.copiesSent = state == printer::JobState::Done ? 2 : 0;
    return status;
}

}  // namespace

void test_the_job_history_is_empty_before_the_first_job() {
    ManualClock clock;
    JobHistory history(clock);

    TEST_ASSERT_EQUAL_size_t(0, history.jobs().size());
}

void test_each_ended_job_is_recorded_with_its_end_time_oldest_first() {
    ManualClock clock;
    JobHistory history(clock);
    const printer::PrintRequest request;

    history.onJobEnded(ended(1, printer::JobState::Done), request);
    clock.advance(5000);
    history.onJobEnded(ended(2, printer::JobState::Cancelled), request);

    TEST_ASSERT_EQUAL_size_t(2, history.jobs().size());
    TEST_ASSERT_EQUAL_STRING("b7f2-1", history.jobs()[0].status.id.c_str());
    TEST_ASSERT_EQUAL_INT64(100000, history.jobs()[0].uptimeMs);
    TEST_ASSERT_EQUAL_STRING("b7f2-2", history.jobs()[1].status.id.c_str());
    TEST_ASSERT_TRUE(history.jobs()[1].status.state == printer::JobState::Cancelled);
    TEST_ASSERT_EQUAL_INT64(105000, history.jobs()[1].uptimeMs);
}

void test_only_the_last_20_jobs_are_kept() {
    ManualClock clock;
    JobHistory history(clock);
    const printer::PrintRequest request;

    for (int n = 1; n <= 25; n++) {
        history.onJobEnded(ended(n, printer::JobState::Done), request);
    }

    TEST_ASSERT_EQUAL_size_t(JobHistory::kLength, history.jobs().size());
    TEST_ASSERT_EQUAL_STRING("b7f2-6", history.jobs().front().status.id.c_str());
    TEST_ASSERT_EQUAL_STRING("b7f2-25", history.jobs().back().status.id.c_str());
}

void runJobHistoryTests() {
    RUN_TEST(test_the_job_history_is_empty_before_the_first_job);
    RUN_TEST(test_each_ended_job_is_recorded_with_its_end_time_oldest_first);
    RUN_TEST(test_only_the_last_20_jobs_are_kept);
}
