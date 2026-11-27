#pragma once

#include <cstdint>
#include <utility>
#include <vector>

#include "printer/SessionListener.h"
#include "printer/StatusListener.h"

/// Records what a PrinterSession reports.
class RecordingListener : public printer::StatusListener, public printer::SessionListener {
public:
    void onStatusByte(printer::Printer printer, uint8_t status) override {
        statusBytes.emplace_back(printer, status);
    }

    void onSendDone(printer::Printer printer, bool ok) override {
        sendsDone.emplace_back(printer, ok);
    }

    void onConnectionChanged(bool connected) override {
        connectionChanges.push_back(connected);
    }

    std::vector<std::pair<printer::Printer, uint8_t>> statusBytes;
    std::vector<std::pair<printer::Printer, bool>> sendsDone;
    std::vector<bool> connectionChanges;
};
