#include <cstdint>
#include <vector>

#include "FixedCalibration.h"
#include "PrinterRig.h"
#include "RecordingObserver.h"
#include "printer/DymoEncoder.h"
#include "printer/JobRunner.h"
#include "unity.h"

using printer::DymoEncoder;
using printer::JobError;
using printer::JobRunner;
using printer::JobState;
using printer::Printer;
using printer::PrintRequest;
using printer::StartRefusal;

namespace {

constexpr uint8_t kLabelOut = PrinterRig::kLabelOut;
constexpr uint8_t kTapeOut = PrinterRig::kTapeOut;

PrintRequest tapeJob(uint8_t copies) {
    PrintRequest request;
    request.printer = Printer::Tape;
    request.media = "tape-12";
    request.bytesPerRow = 2;
    request.rows = 3;
    request.copies = copies;
    request.raster = {0x01, 0x02, 0x03, 0x04, 0x05, 0x06};
    return request;
}

PrintRequest labelJob(uint8_t copies) {
    PrintRequest request;
    request.printer = Printer::Label;
    request.media = "paper-28x89";
    request.bytesPerRow = 2;
    request.rows = 2;
    request.copies = copies;
    request.pageLength = 300;
    request.raster = {0xf0, 0x0f, 0x0f, 0xf0};
    return request;
}

std::vector<uint8_t> copies(const PrintRequest& request, int count) {
    const auto one = DymoEncoder().encodeCopy(request);
    std::vector<uint8_t> all;
    for (int i = 0; i < count; i++) {
        all.insert(all.end(), one.begin(), one.end());
    }
    return all;
}

void assertBytes(const std::vector<uint8_t>& expected, const std::vector<uint8_t>& actual) {
    TEST_ASSERT_EQUAL_size_t(expected.size(), actual.size());
    if (!expected.empty()) {
        TEST_ASSERT_EQUAL_HEX8_ARRAY(expected.data(), actual.data(), expected.size());
    }
}

void assertState(JobState expected, JobState actual) {
    TEST_ASSERT_EQUAL_INT(static_cast<int>(expected), static_cast<int>(actual));
}

void assertError(JobError expected, JobError actual) {
    TEST_ASSERT_EQUAL_INT(static_cast<int>(expected), static_cast<int>(actual));
}

const printer::JobStatus& job(const PrinterRig& rig) {
    TEST_ASSERT_TRUE_MESSAGE(rig.runner.job().has_value(), "no job");
    return *rig.runner.job();
}

const PrintRequest& lastRequest(const PrinterRig& rig) {
    TEST_ASSERT_TRUE_MESSAGE(rig.runner.lastRequest().has_value(), "no last request");
    return *rig.runner.lastRequest();
}

void runUntilSent(PrinterRig& rig, uint8_t copiesSent) {
    for (int i = 0; i < 200; i++) {
        if (rig.runner.job() && job(rig).copiesSent >= copiesSent) {
            return;
        }
        rig.run(100);
    }
    TEST_FAIL_MESSAGE("the copies never went out");
}

void test_a_job_gets_the_next_id_and_starts_sending() {
    PrinterRig rig;

    const auto id = rig.runner.start(tapeJob(2));

    TEST_ASSERT_TRUE(id.has_value());
    TEST_ASSERT_EQUAL_STRING("b7f2-1", id->c_str());
    const auto& status = job(rig);
    TEST_ASSERT_EQUAL_STRING("b7f2-1", status.id.c_str());
    TEST_ASSERT_TRUE(status.printer == Printer::Tape);
    TEST_ASSERT_EQUAL_STRING("tape-12", status.media.c_str());
    assertState(JobState::Sending, status.state);
    TEST_ASSERT_EQUAL_UINT8(2, status.copies);
    TEST_ASSERT_EQUAL_UINT8(0, status.copiesSent);
    TEST_ASSERT_TRUE(rig.runner.busy());
}

void test_a_tape_job_sends_every_copy_cut_and_ends_done() {
    PrinterRig rig;
    const PrintRequest request = tapeJob(3);
    rig.runner.start(request);

    rig.run(2000);

    assertBytes(copies(request, 3), rig.fake.jobBytes(kTapeOut));
    assertState(JobState::Done, job(rig).state);
    TEST_ASSERT_EQUAL_UINT8(3, job(rig).copiesSent);
    TEST_ASSERT_FALSE(rig.runner.busy());
}

void test_a_second_job_while_busy_is_refused() {
    PrinterRig rig;
    rig.runner.start(tapeJob(1));

    const auto second = rig.runner.start(tapeJob(1));

    TEST_ASSERT_FALSE(second.has_value());
    TEST_ASSERT_TRUE(second.error() == StartRefusal::Busy);
    TEST_ASSERT_EQUAL_STRING("b7f2-1", job(rig).id.c_str());
}

void test_a_job_with_the_printer_unplugged_is_refused() {
    PrinterRig rig;
    rig.fake.unplug();
    rig.fake.deliver();

    const auto id = rig.runner.start(tapeJob(1));

    TEST_ASSERT_FALSE(id.has_value());
    TEST_ASSERT_TRUE(id.error() == StartRefusal::PrinterDisconnected);
    TEST_ASSERT_FALSE(rig.runner.job().has_value());
}

void test_ids_count_up_across_jobs() {
    PrinterRig rig;
    rig.runner.start(tapeJob(1));
    rig.run(2000);

    const auto id = rig.runner.start(tapeJob(1));

    TEST_ASSERT_TRUE(id.has_value());
    TEST_ASSERT_EQUAL_STRING("b7f2-2", id->c_str());
}

void test_a_tape_job_with_no_cassette_waits_with_nothing_sent() {
    PrinterRig rig;
    rig.fake.removeCassette();
    rig.runner.start(tapeJob(1));

    rig.run(60000);

    assertState(JobState::WaitingForMedia, job(rig).state);
    TEST_ASSERT_TRUE(rig.runner.busy());
    TEST_ASSERT_EQUAL_size_t(0, rig.fake.jobBytes(kTapeOut).size());
    TEST_ASSERT_EQUAL_size_t(0, rig.fake.heldBytes(kTapeOut));
}

void test_inserting_the_cassette_starts_the_waiting_job() {
    PrinterRig rig;
    rig.fake.removeCassette();
    const PrintRequest request = tapeJob(2);
    rig.runner.start(request);
    rig.run(3000);

    rig.fake.insertCassette();
    rig.run(3000);

    assertBytes(copies(request, 2), rig.fake.jobBytes(kTapeOut));
    assertState(JobState::Done, job(rig).state);
}

void test_the_poller_stays_on_the_job_printer_while_it_waits() {
    PrinterRig rig;
    rig.fake.removeCassette();
    rig.runner.start(tapeJob(1));

    for (int i = 0; i < 100; i++) {
        rig.poller.request(Printer::Label);
        rig.run(100);
    }

    TEST_ASSERT_TRUE(rig.poller.checked() == Printer::Tape);
    TEST_ASSERT_EQUAL_size_t(0, rig.fake.statusRequests(kLabelOut));
}

void test_the_poller_is_released_when_the_job_ends() {
    PrinterRig rig;
    rig.runner.start(tapeJob(1));
    rig.run(2000);

    rig.poller.request(Printer::Label);
    rig.run(6000);

    TEST_ASSERT_TRUE(rig.poller.checked() == Printer::Label);
}

void test_cancel_discards_a_waiting_job() {
    PrinterRig rig;
    rig.fake.removeCassette();
    rig.runner.start(tapeJob(2));
    rig.run(2000);

    TEST_ASSERT_TRUE(rig.runner.cancel());
    rig.fake.insertCassette();
    rig.run(3000);

    assertState(JobState::Cancelled, job(rig).state);
    TEST_ASSERT_EQUAL_UINT8(0, job(rig).copiesSent);
    TEST_ASSERT_FALSE(rig.runner.busy());
    TEST_ASSERT_EQUAL_size_t(0, rig.fake.jobBytes(kTapeOut).size());
}

void test_cancel_stops_after_the_copy_in_flight() {
    PrinterRig rig;
    const PrintRequest request = tapeJob(5);
    rig.runner.start(request);
    runUntilSent(rig, 1);
    // The cassette is pulled while copy 2 goes out: the printer holds it.
    rig.fake.removeCassette();
    rig.run(500);
    TEST_ASSERT_GREATER_THAN_size_t(0, rig.fake.heldBytes(kTapeOut));
    const uint8_t sentBefore = job(rig).copiesSent;

    TEST_ASSERT_TRUE(rig.runner.cancel());
    rig.run(1000);
    TEST_ASSERT_TRUE(rig.runner.busy());
    TEST_ASSERT_GREATER_THAN_size_t(0, rig.fake.heldBytes(kTapeOut));

    rig.fake.insertCassette();
    rig.run(1000);

    assertState(JobState::Cancelled, job(rig).state);
    TEST_ASSERT_EQUAL_UINT8(sentBefore + 1, job(rig).copiesSent);
    TEST_ASSERT_LESS_THAN_UINT8(5, job(rig).copiesSent);
    assertBytes(copies(request, sentBefore + 1), rig.fake.jobBytes(kTapeOut));
}

void test_cancel_with_no_job_does_nothing() {
    PrinterRig rig;

    TEST_ASSERT_FALSE(rig.runner.cancel());
    TEST_ASSERT_FALSE(rig.runner.job().has_value());
}

void test_cancel_after_a_finished_job_does_nothing() {
    PrinterRig rig;
    rig.runner.start(tapeJob(1));
    rig.run(2000);

    TEST_ASSERT_FALSE(rig.runner.cancel());
    assertState(JobState::Done, job(rig).state);
}

void test_a_label_job_is_done_only_after_the_settle_window() {
    PrinterRig rig;
    const PrintRequest request = labelJob(2);
    rig.runner.start(request);
    runUntilSent(rig, 2);

    rig.run(JobRunner::kLabelSettleMs - 200);
    assertState(JobState::Sending, job(rig).state);
    TEST_ASSERT_TRUE(rig.runner.busy());

    rig.run(200);
    assertState(JobState::Done, job(rig).state);
    assertBytes(copies(request, 2), rig.fake.jobBytes(kLabelOut));
}

void test_the_label_settle_window_is_the_measured_2_s() {
    // The real 450 Duo reported paper-out 740 ms after a label job started; plus at least 1 s headroom.
    TEST_ASSERT_EQUAL_INT64(2000, JobRunner::kLabelSettleMs);
}

void test_a_label_job_never_waits_even_with_no_paper() {
    PrinterRig rig;
    rig.fake.removePaper();
    const PrintRequest request = labelJob(1);
    rig.runner.start(request);

    rig.run(500);

    assertBytes(copies(request, 1), rig.fake.jobBytes(kLabelOut));
}

void test_a_label_job_with_no_paper_fails_with_paper_out() {
    PrinterRig rig;
    rig.fake.removePaper();
    rig.runner.start(labelJob(1));

    rig.run(JobRunner::kLabelSettleMs + 1000);

    assertState(JobState::Failed, job(rig).state);
    assertError(JobError::PaperOut, job(rig).error);
    TEST_ASSERT_EQUAL_UINT8(0, job(rig).copiesSent);
    TEST_ASSERT_FALSE(rig.runner.busy());
}

void test_paper_running_out_mid_job_counts_the_failed_copy_as_not_sent() {
    PrinterRig rig;
    rig.runner.start(labelJob(5));
    runUntilSent(rig, 2);
    rig.fake.removePaper();

    rig.run(20000);

    assertState(JobState::Failed, job(rig).state);
    assertError(JobError::PaperOut, job(rig).error);
    TEST_ASSERT_LESS_THAN_UINT8(5, job(rig).copiesSent);
    TEST_ASSERT_GREATER_OR_EQUAL_UINT8(2, job(rig).copiesSent);
}

void test_paper_out_from_before_the_job_does_not_fail_a_job_after_reloading() {
    PrinterRig rig;
    rig.fake.removePaper();
    rig.runner.start(labelJob(1));
    rig.run(5000);
    assertError(JobError::PaperOut, job(rig).error);

    rig.fake.loadPaper();
    rig.runner.start(labelJob(1));
    rig.run(5000);

    assertState(JobState::Done, job(rig).state);
}

void test_unplugging_while_waiting_fails_the_job() {
    PrinterRig rig;
    rig.fake.removeCassette();
    rig.runner.start(tapeJob(1));
    rig.run(2000);

    rig.fake.unplug();
    rig.run(200);

    assertState(JobState::Failed, job(rig).state);
    assertError(JobError::PrinterDisconnected, job(rig).error);
    TEST_ASSERT_FALSE(rig.runner.busy());
}

void test_unplugging_mid_job_fails_with_the_copies_sent_so_far() {
    PrinterRig rig;
    rig.runner.start(tapeJob(5));
    runUntilSent(rig, 1);
    rig.fake.removeCassette();
    rig.run(300);
    TEST_ASSERT_GREATER_THAN_size_t(0, rig.fake.heldBytes(kTapeOut));
    const uint8_t sentBefore = job(rig).copiesSent;

    rig.fake.unplug();
    rig.run(200);

    assertState(JobState::Failed, job(rig).state);
    assertError(JobError::PrinterDisconnected, job(rig).error);
    TEST_ASSERT_EQUAL_UINT8(sentBefore, job(rig).copiesSent);
}

void test_the_rows_are_kept_until_the_next_job() {
    PrinterRig rig;
    rig.runner.start(tapeJob(1));
    rig.run(2000);

    TEST_ASSERT_TRUE(rig.runner.lastRequest().has_value());
    assertBytes(tapeJob(1).raster, lastRequest(rig).raster);

    rig.runner.start(labelJob(1));
    assertBytes(labelJob(1).raster, lastRequest(rig).raster);
}

void test_the_observer_hears_each_job_end_once() {
    PrinterRig rig;
    RecordingObserver observer;
    rig.runner.addObserver(&observer);
    rig.runner.start(tapeJob(2));
    rig.run(5000);
    rig.fake.removeCassette();
    rig.runner.start(tapeJob(1));
    rig.run(2000);
    rig.runner.cancel();
    rig.run(2000);

    TEST_ASSERT_EQUAL_size_t(2, observer.ended.size());
    assertState(JobState::Done, observer.ended[0].state);
    TEST_ASSERT_EQUAL_UINT8(2, observer.ended[0].copiesSent);
    assertState(JobState::Cancelled, observer.ended[1].state);
    TEST_ASSERT_EQUAL_STRING("tape-12", observer.media[1].c_str());
}

void test_every_observer_hears_the_job_end_in_the_order_added() {
    PrinterRig rig;
    RecordingObserver lastMedia;
    RecordingObserver history;
    rig.runner.addObserver(&lastMedia);
    rig.runner.addObserver(&history);
    rig.runner.start(tapeJob(1));
    rig.run(5000);

    TEST_ASSERT_EQUAL_size_t(1, lastMedia.ended.size());
    TEST_ASSERT_EQUAL_size_t(1, history.ended.size());
    assertState(JobState::Done, history.ended[0].state);
}

void assertRefused(PrinterRig& rig, PrintRequest request) {
    const auto id = rig.runner.start(std::move(request));
    TEST_ASSERT_FALSE(id.has_value());
    TEST_ASSERT_TRUE(id.error() == StartRefusal::BadRequest);
    TEST_ASSERT_FALSE(rig.runner.busy());
}

void test_malformed_jobs_are_refused_before_anything_is_sent() {
    PrinterRig rig;

    PrintRequest shortRaster = tapeJob(1);
    shortRaster.raster.pop_back();
    assertRefused(rig, shortRaster);
    PrintRequest wideTape = tapeJob(1);
    wideTape.bytesPerRow = 17;
    wideTape.rows = 1;
    wideTape.raster.assign(17, 0x00);
    assertRefused(rig, wideTape);
    PrintRequest wideLabel = labelJob(1);
    wideLabel.bytesPerRow = 85;
    wideLabel.rows = 1;
    wideLabel.raster.assign(85, 0x00);
    assertRefused(rig, wideLabel);
    PrintRequest empty = tapeJob(1);
    empty.bytesPerRow = 0;
    empty.rows = 0;
    empty.raster.clear();
    assertRefused(rig, empty);
    assertRefused(rig, tapeJob(0));
    assertRefused(rig, tapeJob(100));

    rig.run(2000);
    TEST_ASSERT_EQUAL_size_t(0, rig.fake.jobBytes(kTapeOut).size());
    TEST_ASSERT_EQUAL_size_t(0, rig.fake.jobBytes(kLabelOut).size());
}

void test_a_job_whose_status_channel_dies_fails_instead_of_waiting_forever() {
    PrinterRig rig;
    rig.runner.start(tapeJob(1));

    rig.fake.stallIn(0x85);
    rig.run(1000);

    assertState(JobState::Failed, job(rig).state);
    assertError(JobError::PrinterDisconnected, job(rig).error);
    TEST_ASSERT_FALSE(rig.runner.busy());
}

void test_a_job_prints_every_copy_with_the_offset_its_media_had_when_it_started() {
    PrinterRig rig;
    FixedCalibration calibration;
    calibration.offsets["paper-28x89"] = printer::CalibrationOffset{8, -1};
    calibration.offsets["tape-12"] = printer::CalibrationOffset{5, 0};
    rig.runner.setCalibration(&calibration);
    const PrintRequest request = labelJob(2);
    rig.runner.start(request);

    calibration.offsets["paper-28x89"] = printer::CalibrationOffset{-8, 0};
    rig.run(4000);

    const auto one = DymoEncoder().encodeCopy(request, printer::CalibrationOffset{8, -1});
    std::vector<uint8_t> both(one);
    both.insert(both.end(), one.begin(), one.end());
    assertBytes(both, rig.fake.jobBytes(kLabelOut));
    assertBytes(one, *rig.runner.lastCopy());
}

void test_a_job_without_calibration_prints_unmoved() {
    PrinterRig rig;
    FixedCalibration calibration;
    rig.runner.setCalibration(&calibration);
    const PrintRequest request = tapeJob(1);
    rig.runner.start(request);

    rig.run(2000);

    assertBytes(copies(request, 1), rig.fake.jobBytes(kTapeOut));
    TEST_ASSERT_EQUAL_INT(1, calibration.lookups);
}

}  // namespace

void runJobRunnerTests() {
    RUN_TEST(test_a_job_prints_every_copy_with_the_offset_its_media_had_when_it_started);
    RUN_TEST(test_a_job_without_calibration_prints_unmoved);
    RUN_TEST(test_a_job_gets_the_next_id_and_starts_sending);
    RUN_TEST(test_a_tape_job_sends_every_copy_cut_and_ends_done);
    RUN_TEST(test_a_second_job_while_busy_is_refused);
    RUN_TEST(test_a_job_with_the_printer_unplugged_is_refused);
    RUN_TEST(test_ids_count_up_across_jobs);
    RUN_TEST(test_a_tape_job_with_no_cassette_waits_with_nothing_sent);
    RUN_TEST(test_inserting_the_cassette_starts_the_waiting_job);
    RUN_TEST(test_the_poller_stays_on_the_job_printer_while_it_waits);
    RUN_TEST(test_the_poller_is_released_when_the_job_ends);
    RUN_TEST(test_cancel_discards_a_waiting_job);
    RUN_TEST(test_cancel_stops_after_the_copy_in_flight);
    RUN_TEST(test_cancel_with_no_job_does_nothing);
    RUN_TEST(test_cancel_after_a_finished_job_does_nothing);
    RUN_TEST(test_a_label_job_is_done_only_after_the_settle_window);
    RUN_TEST(test_the_label_settle_window_is_the_measured_2_s);
    RUN_TEST(test_a_label_job_never_waits_even_with_no_paper);
    RUN_TEST(test_a_label_job_with_no_paper_fails_with_paper_out);
    RUN_TEST(test_paper_running_out_mid_job_counts_the_failed_copy_as_not_sent);
    RUN_TEST(test_paper_out_from_before_the_job_does_not_fail_a_job_after_reloading);
    RUN_TEST(test_unplugging_while_waiting_fails_the_job);
    RUN_TEST(test_unplugging_mid_job_fails_with_the_copies_sent_so_far);
    RUN_TEST(test_the_rows_are_kept_until_the_next_job);
    RUN_TEST(test_the_observer_hears_each_job_end_once);
    RUN_TEST(test_every_observer_hears_the_job_end_in_the_order_added);
    RUN_TEST(test_malformed_jobs_are_refused_before_anything_is_sent);
    RUN_TEST(test_a_job_whose_status_channel_dies_fails_instead_of_waiting_forever);
}
