#pragma once

#include <atomic>

#include "esp_err.h"

/// Setup mode's DNS catch-all: a UDP task on port 53 that answers every query through DnsResponder with the
/// access point's address.
class CaptiveDns {
public:
    esp_err_t start();
    /// The task closes its socket and ends within a second.
    void stop();

private:
    static void run(void* self);

    std::atomic<bool> running_ = false;
};
