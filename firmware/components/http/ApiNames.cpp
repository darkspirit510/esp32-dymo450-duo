#include "http/ApiNames.h"

namespace http {

std::optional<printer::Printer> ApiNames::printerFrom(std::optional<std::string_view> name) {
    if (name == "tape") {
        return printer::Printer::Tape;
    }
    if (name == "label") {
        return printer::Printer::Label;
    }
    return std::nullopt;
}

std::string_view ApiNames::of(printer::Printer printer) {
    switch (printer) {
        case printer::Printer::Label:
            return "label";
        case printer::Printer::Tape:
            return "tape";
    }
    return "tape";
}

std::string_view ApiNames::of(printer::PrinterState state) {
    switch (state) {
        case printer::PrinterState::Ready:
            return "ready";
        case printer::PrinterState::NoCassette:
            return "no-cassette";
        case printer::PrinterState::PaperOut:
            return "paper-out";
        case printer::PrinterState::NotChecked:
            return "not-checked";
    }
    return "not-checked";
}

std::string_view ApiNames::of(printer::JobState state) {
    switch (state) {
        case printer::JobState::Sending:
            return "sending";
        case printer::JobState::WaitingForMedia:
            return "waiting-for-media";
        case printer::JobState::Done:
            return "done";
        case printer::JobState::Failed:
            return "failed";
        case printer::JobState::Cancelled:
            return "cancelled";
    }
    return "failed";
}

std::string_view ApiNames::of(printer::JobError error) {
    switch (error) {
        case printer::JobError::None:
            return {};
        case printer::JobError::PaperOut:
            return "paper-out";
        case printer::JobError::PrinterDisconnected:
            return "printer-disconnected";
    }
    return {};
}

std::string_view ApiNames::of(ApiError error) {
    switch (error) {
        case ApiError::BadRequest:
            return "bad-request";
        case ApiError::BadGeometry:
            return "bad-geometry";
        case ApiError::TooLarge:
            return "too-large";
        case ApiError::Busy:
            return "busy";
        case ApiError::PrinterDisconnected:
            return "printer-disconnected";
        case ApiError::InvalidHostname:
            return "invalid-hostname";
        case ApiError::InvalidNtpServer:
            return "invalid-ntp-server";
        case ApiError::NoJob:
            return "no-job";
        case ApiError::UnknownMedia:
            return "unknown-media";
        case ApiError::OutOfRange:
            return "out-of-range";
    }
    return "bad-request";
}

std::string_view ApiNames::of(device_clock::TimeSource source) {
    switch (source) {
        case device_clock::TimeSource::None:
            return "none";
        case device_clock::TimeSource::Browser:
            return "browser";
        case device_clock::TimeSource::Ntp:
            return "ntp";
    }
    return "none";
}

std::string_view ApiNames::of(diagnostics::ResetReason reason) {
    using diagnostics::ResetReason;
    switch (reason) {
        case ResetReason::Unknown:
            return "unknown";
        case ResetReason::PowerOn:
            return "power-on";
        case ResetReason::External:
            return "external";
        case ResetReason::Software:
            return "software";
        case ResetReason::Panic:
            return "panic";
        case ResetReason::InterruptWatchdog:
            return "interrupt-watchdog";
        case ResetReason::TaskWatchdog:
            return "task-watchdog";
        case ResetReason::Watchdog:
            return "watchdog";
        case ResetReason::DeepSleep:
            return "deep-sleep";
        case ResetReason::Brownout:
            return "brownout";
        case ResetReason::Sdio:
            return "sdio";
        case ResetReason::Usb:
            return "usb";
        case ResetReason::Jtag:
            return "jtag";
        case ResetReason::Efuse:
            return "efuse";
        case ResetReason::PowerGlitch:
            return "power-glitch";
        case ResetReason::CpuLockup:
            return "cpu-lockup";
    }
    return "unknown";
}

std::string_view ApiNames::of(diagnostics::LogLevel level) {
    using diagnostics::LogLevel;
    switch (level) {
        case LogLevel::Error:
            return "error";
        case LogLevel::Warn:
            return "warn";
        case LogLevel::Info:
            return "info";
        case LogLevel::Debug:
            return "debug";
        case LogLevel::Verbose:
            return "verbose";
    }
    return "info";
}

int ApiNames::httpStatus(ApiError error) {
    switch (error) {
        case ApiError::BadRequest:
        case ApiError::BadGeometry:
        case ApiError::InvalidHostname:
        case ApiError::InvalidNtpServer:
        case ApiError::UnknownMedia:
        case ApiError::OutOfRange:
            return 400;
        case ApiError::NoJob:
            return 404;
        case ApiError::TooLarge:
            return 413;
        case ApiError::Busy:
            return 409;
        case ApiError::PrinterDisconnected:
            return 503;
    }
    return 400;
}

}  // namespace http
