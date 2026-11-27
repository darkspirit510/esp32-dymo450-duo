#pragma once

#include <cstdint>
#include <span>
#include <vector>

#include "printer/UsbTransportListener.h"

/// Records every event a UsbTransport reports.
class RecordingTransportListener : public printer::UsbTransportListener {
public:
    struct Event {
        const char* kind;
        uint8_t endpoint;
        printer::TransferStatus status;
        std::vector<uint8_t> data;
    };

    void onAttached() override {
        events.push_back({"attached", 0, printer::TransferStatus::Completed, {}});
    }

    void onDetached() override {
        events.push_back({"detached", 0, printer::TransferStatus::Completed, {}});
    }

    void onClearHaltDone(uint8_t endpoint, printer::TransferStatus status) override {
        events.push_back({"halt", endpoint, status, {}});
    }

    void onInDone(uint8_t endpoint, printer::TransferStatus status, std::span<const uint8_t> data) override {
        events.push_back({"in", endpoint, status, std::vector<uint8_t>(data.begin(), data.end())});
    }

    void onOutDone(uint8_t endpoint, printer::TransferStatus status) override {
        events.push_back({"out", endpoint, status, {}});
    }

    std::vector<Event> events;
};
