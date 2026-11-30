#include <vector>

#include "FakeUpdateGate.h"
#include "ImageBytes.h"
#include "MemoryUpdateRecordStore.h"
#include "RecordingRestart.h"
#include "ScriptedImageStream.h"
#include "ota/OtaProgress.h"
#include "ota/Updater.h"
#include "unity.h"

using ota::OtaError;
using ota::OtaProgress;
using ota::OtaState;
using ota::Updater;

namespace {

constexpr size_t kImageBytes = 1000;

/// An Updater for this project on the ESP32-S3, with its collaborators.
struct UpdaterRig {
    FakeUpdateGate gate;
    MemoryUpdateRecordStore records;
    RecordingRestart restart;
    Updater updater{gate, records, restart, ota::ImageRules{"dymo450duo", ImageBytes::kEsp32s3}};
};

ScriptedImageStream goodImage() {
    return ScriptedImageStream(ImageBytes::app("dymo450duo", "150-gdef5678"), kImageBytes, 4);
}

}  // namespace

void test_an_update_holds_busy_writes_the_image_records_the_target_and_restarts() {
    UpdaterRig rig;
    auto stream = goodImage();
    std::vector<OtaProgress> seen;
    stream.onWrite = [&] { seen.push_back(rig.updater.progress()); };
    stream.onFinish = [&] { seen.push_back(rig.updater.progress()); };

    TEST_ASSERT_TRUE(rig.updater.reserve());
    TEST_ASSERT_TRUE(rig.gate.held);
    const auto result = rig.updater.run(stream);

    TEST_ASSERT_TRUE(result.has_value());
    TEST_ASSERT_TRUE(stream.finished);
    TEST_ASSERT_TRUE(seen.front().state == OtaState::Downloading);
    TEST_ASSERT_EQUAL_size_t(kImageBytes, seen.front().total);
    TEST_ASSERT_TRUE(seen.back().state == OtaState::Verifying);
    TEST_ASSERT_TRUE(rig.updater.progress().state == OtaState::Restarting);
    TEST_ASSERT_EQUAL_size_t(kImageBytes, rig.updater.progress().done);
    TEST_ASSERT_EQUAL_STRING("150-gdef5678", rig.records.stored->version.c_str());
    TEST_ASSERT_EQUAL_STRING("ota_1", rig.records.stored->partition.c_str());
    TEST_ASSERT_EQUAL_INT(1, rig.restart.requests);
    // The device restarts with busy still set, so nothing starts in between.
    TEST_ASSERT_TRUE(rig.gate.held);
}

void test_a_waiting_or_running_job_or_another_update_blocks_an_update() {
    UpdaterRig rig;
    rig.gate.jobRunning = true;

    TEST_ASSERT_FALSE(rig.updater.reserve());

    rig.gate.jobRunning = false;
    TEST_ASSERT_TRUE(rig.updater.reserve());
    TEST_ASSERT_FALSE(rig.updater.reserve());
}

void test_another_projects_image_is_refused_before_anything_is_written() {
    UpdaterRig rig;
    ScriptedImageStream stream(ImageBytes::app("other_project", "150-gdef5678"), kImageBytes, 4);

    TEST_ASSERT_TRUE(rig.updater.reserve());
    const auto result = rig.updater.run(stream);

    TEST_ASSERT_TRUE(result.error() == OtaError::WrongImage);
    TEST_ASSERT_EQUAL_INT(0, stream.written);
    TEST_ASSERT_FALSE(stream.finished);
    TEST_ASSERT_FALSE(rig.gate.held);
    TEST_ASSERT_EQUAL_INT(0, rig.restart.requests);
    TEST_ASSERT_FALSE(rig.records.stored.has_value());
    TEST_ASSERT_TRUE(rig.updater.progress().state == OtaState::Idle);
    TEST_ASSERT_TRUE(*rig.updater.progress().error == OtaError::WrongImage);
}

void test_full_flash_bin_is_the_wrong_image() {
    UpdaterRig rig;
    ScriptedImageStream stream(ImageBytes::bootloader(), kImageBytes, 4);

    TEST_ASSERT_TRUE(rig.updater.reserve());

    TEST_ASSERT_TRUE(rig.updater.run(stream).error() == OtaError::WrongImage);
    TEST_ASSERT_EQUAL_INT(0, stream.written);
}

void test_a_download_that_breaks_off_drops_the_image_and_keeps_the_running_app() {
    UpdaterRig rig;
    auto stream = goodImage();
    stream.writeErrorAtPart = 2;

    TEST_ASSERT_TRUE(rig.updater.reserve());
    const auto result = rig.updater.run(stream);

    TEST_ASSERT_TRUE(result.error() == OtaError::DownloadFailed);
    TEST_ASSERT_TRUE(stream.aborted);
    TEST_ASSERT_FALSE(stream.finished);
    TEST_ASSERT_FALSE(rig.gate.held);
    TEST_ASSERT_EQUAL_INT(0, rig.restart.requests);
    TEST_ASSERT_FALSE(rig.records.stored.has_value());
}

void test_an_image_that_fails_verification_never_boots() {
    UpdaterRig rig;
    auto stream = goodImage();
    stream.finishError = OtaError::VerifyFailed;

    TEST_ASSERT_TRUE(rig.updater.reserve());
    const auto result = rig.updater.run(stream);

    TEST_ASSERT_TRUE(result.error() == OtaError::VerifyFailed);
    TEST_ASSERT_FALSE(rig.gate.held);
    TEST_ASSERT_EQUAL_INT(0, rig.restart.requests);
    TEST_ASSERT_FALSE(rig.records.stored.has_value());
    TEST_ASSERT_TRUE(*rig.updater.progress().error == OtaError::VerifyFailed);
}

void test_a_stream_that_fails_to_open_is_reported_as_it_failed() {
    UpdaterRig rig;
    auto stream = goodImage();
    stream.openError = OtaError::NoInternet;

    TEST_ASSERT_TRUE(rig.updater.reserve());

    TEST_ASSERT_TRUE(rig.updater.run(stream).error() == OtaError::NoInternet);
    TEST_ASSERT_FALSE(rig.gate.held);
}

void test_the_next_update_clears_the_last_error() {
    UpdaterRig rig;
    ScriptedImageStream wrong(ImageBytes::bootloader(), kImageBytes, 4);
    TEST_ASSERT_TRUE(rig.updater.reserve());
    (void)rig.updater.run(wrong);

    TEST_ASSERT_TRUE(rig.updater.reserve());

    TEST_ASSERT_FALSE(rig.updater.progress().error.has_value());
    TEST_ASSERT_TRUE(rig.updater.progress().state == OtaState::Downloading);
}

void runUpdaterTests() {
    RUN_TEST(test_an_update_holds_busy_writes_the_image_records_the_target_and_restarts);
    RUN_TEST(test_a_waiting_or_running_job_or_another_update_blocks_an_update);
    RUN_TEST(test_another_projects_image_is_refused_before_anything_is_written);
    RUN_TEST(test_full_flash_bin_is_the_wrong_image);
    RUN_TEST(test_a_download_that_breaks_off_drops_the_image_and_keeps_the_running_app);
    RUN_TEST(test_an_image_that_fails_verification_never_boots);
    RUN_TEST(test_a_stream_that_fails_to_open_is_reported_as_it_failed);
    RUN_TEST(test_the_next_update_clears_the_last_error);
}
