#include <cstring>
#include <string>

#include "http/StatusJson.h"
#include "http/StatusView.h"
#include "unity.h"

using http::StatusJson;
using http::StatusView;
using printer::JobError;
using printer::JobState;
using printer::JobStatus;
using printer::Printer;
using printer::PrinterState;

namespace {

/// With no time source, no update check yet, no update running and none to report.
const std::string kEmptyTail =
    R"("time":null,"timeSource":"none",)"
    R"("update":{"available":false,"latest":null,"checkedAgoS":null},)"
    R"("ota":{"state":"idle","done":0,"total":0,"error":null},)"
    R"("lastUpdate":null})";

StatusView idleTape() {
    StatusView view;
    view.connected = true;
    view.checked = Printer::Tape;
    view.label = PrinterState::NotChecked;
    view.tape = PrinterState::Ready;
    view.busy = false;
    view.version = "142-gabc1234";
    view.uptimeMs = 5400000;
    return view;
}

}  // namespace

void test_status_before_any_job_has_a_null_job() {
    TEST_ASSERT_EQUAL_STRING(
        (R"({"connected":true,"checked":"tape","label":{"state":"not-checked"},"tape":{"state":"ready"},)"
         R"("busy":false,"job":null,"version":"142-gabc1234","uptimeMs":5400000,)" +
         kEmptyTail)
            .c_str(),
        StatusJson::build(idleTape()).c_str());
}

void test_status_of_the_spec_example_job_waiting_for_media() {
    StatusView view = idleTape();
    view.busy = true;
    view.job = JobStatus{"b7f2-12", Printer::Tape, "tape-12", JobState::WaitingForMedia, 2, 1, JobError::None};

    TEST_ASSERT_EQUAL_STRING(
        (R"({"connected":true,"checked":"tape","label":{"state":"not-checked"},"tape":{"state":"ready"},)"
         R"("busy":true,"job":{"id":"b7f2-12","printer":"tape","media":"tape-12","state":"waiting-for-media",)"
         R"("copies":2,"copiesSent":1,"error":null},"version":"142-gabc1234","uptimeMs":5400000,)" +
         kEmptyTail)
            .c_str(),
        StatusJson::build(view).c_str());
}

void test_a_failed_label_job_names_its_error_and_the_printer_its_state() {
    StatusView view = idleTape();
    view.checked = Printer::Label;
    view.label = PrinterState::PaperOut;
    view.tape = PrinterState::NotChecked;
    view.job = JobStatus{"b7f2-3", Printer::Label, "paper-28x89", JobState::Failed, 5, 2, JobError::PaperOut};

    TEST_ASSERT_EQUAL_STRING(
        (R"({"connected":true,"checked":"label","label":{"state":"paper-out"},"tape":{"state":"not-checked"},)"
         R"("busy":false,"job":{"id":"b7f2-3","printer":"label","media":"paper-28x89","state":"failed",)"
         R"("copies":5,"copiesSent":2,"error":"paper-out"},"version":"142-gabc1234","uptimeMs":5400000,)" +
         kEmptyTail)
            .c_str(),
        StatusJson::build(view).c_str());
}

void test_every_job_state_printer_state_and_error_is_kebab_case() {
    StatusView view = idleTape();
    view.connected = false;
    view.tape = PrinterState::NoCassette;
    view.job = JobStatus{"b7f2-4", Printer::Tape, "tape-12", JobState::Sending, 1, 0, JobError::None};
    TEST_ASSERT_NOT_NULL(strstr(StatusJson::build(view).c_str(), R"("connected":false)"));
    TEST_ASSERT_NOT_NULL(strstr(StatusJson::build(view).c_str(), R"("tape":{"state":"no-cassette"})"));
    TEST_ASSERT_NOT_NULL(strstr(StatusJson::build(view).c_str(), R"("state":"sending")"));

    view.job->state = JobState::Done;
    TEST_ASSERT_NOT_NULL(strstr(StatusJson::build(view).c_str(), R"("state":"done")"));
    view.job->state = JobState::Cancelled;
    TEST_ASSERT_NOT_NULL(strstr(StatusJson::build(view).c_str(), R"("state":"cancelled")"));
    view.job->state = JobState::Failed;
    view.job->error = JobError::PrinterDisconnected;
    TEST_ASSERT_NOT_NULL(strstr(StatusJson::build(view).c_str(), R"("error":"printer-disconnected")"));
}

void test_status_with_a_time_source_reports_the_wall_time_and_where_it_came_from() {
    StatusView view = idleTape();
    view.time = 1795000000000;
    view.timeSource = device_clock::TimeSource::Ntp;

    TEST_ASSERT_NOT_NULL(strstr(StatusJson::build(view).c_str(), R"("time":1795000000000,"timeSource":"ntp",)"));

    view.timeSource = device_clock::TimeSource::Browser;

    TEST_ASSERT_NOT_NULL(strstr(StatusJson::build(view).c_str(), R"("time":1795000000000,"timeSource":"browser",)"));
}

void test_status_carries_the_update_check_the_running_update_and_the_last_outcome() {
    StatusView view = idleTape();
    view.busy = true;
    view.update = ota::UpdateInfo{true, "150", 3600};
    view.ota = ota::OtaProgress{ota::OtaState::Downloading, 1000, 2000, std::nullopt};
    view.lastUpdate = ota::LastUpdateReport{ota::UpdateResult::RolledBack, "150-gdef5678"};

    TEST_ASSERT_NOT_NULL(strstr(
        StatusJson::build(view).c_str(),
        R"("update":{"available":true,"latest":"150","checkedAgoS":3600},)"
        R"("ota":{"state":"downloading","done":1000,"total":2000,"error":null},)"
        R"("lastUpdate":{"result":"rolled-back","version":"150-gdef5678"}})"));
}

void test_every_ota_state_result_and_error_is_kebab_case() {
    StatusView view = idleTape();
    view.ota.state = ota::OtaState::Verifying;
    TEST_ASSERT_NOT_NULL(strstr(StatusJson::build(view).c_str(), R"("state":"verifying")"));
    view.ota.state = ota::OtaState::Restarting;
    TEST_ASSERT_NOT_NULL(strstr(StatusJson::build(view).c_str(), R"("state":"restarting")"));

    view.ota = ota::OtaProgress{ota::OtaState::Idle, 0, 0, ota::OtaError::DownloadFailed};
    TEST_ASSERT_NOT_NULL(strstr(StatusJson::build(view).c_str(), R"("ota":{"state":"idle","done":0,"total":0,"error":"ota-download-failed"})"));
    view.ota.error = ota::OtaError::NoInternet;
    TEST_ASSERT_NOT_NULL(strstr(StatusJson::build(view).c_str(), R"("error":"ota-no-internet")"));
    view.ota.error = ota::OtaError::VerifyFailed;
    TEST_ASSERT_NOT_NULL(strstr(StatusJson::build(view).c_str(), R"("error":"ota-verify-failed")"));
    view.ota.error = ota::OtaError::WrongImage;
    TEST_ASSERT_NOT_NULL(strstr(StatusJson::build(view).c_str(), R"("error":"ota-wrong-image")"));

    view.lastUpdate = ota::LastUpdateReport{ota::UpdateResult::Ok, "150-gdef5678"};
    TEST_ASSERT_NOT_NULL(strstr(StatusJson::build(view).c_str(), R"("lastUpdate":{"result":"ok","version":"150-gdef5678"})"));
}

void runStatusJsonTests() {
    RUN_TEST(test_status_before_any_job_has_a_null_job);
    RUN_TEST(test_status_of_the_spec_example_job_waiting_for_media);
    RUN_TEST(test_a_failed_label_job_names_its_error_and_the_printer_its_state);
    RUN_TEST(test_every_job_state_printer_state_and_error_is_kebab_case);
    RUN_TEST(test_status_with_a_time_source_reports_the_wall_time_and_where_it_came_from);
    RUN_TEST(test_status_carries_the_update_check_the_running_update_and_the_last_outcome);
    RUN_TEST(test_every_ota_state_result_and_error_is_kebab_case);
}
