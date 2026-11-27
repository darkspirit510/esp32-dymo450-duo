#pragma once

#include <cstddef>
#include <cstdint>
#include <span>

#include "printer/UsbTransportListener.h"

namespace printer {

/// The USB pipes of the attached 450 Duo. Every call is asynchronous and completes through the listener.
///
/// There is deliberately no way to cancel or abort a transfer: cancelling a pending bulk IN desyncs the
/// data toggle and every later reply is silently dropped (driver rule 1 and 5).
class UsbTransport {
public:
    virtual ~UsbTransport() = default;

    virtual void setListener(UsbTransportListener* listener) = 0;
    /// The raw configuration descriptor; empty while nothing is attached.
    virtual std::span<const uint8_t> configDescriptor() const = 0;
    /// Sends CLEAR_FEATURE(ENDPOINT_HALT) for `endpoint` on EP0. One control transfer at a time.
    virtual bool submitClearHalt(uint8_t endpoint) = 0;
    /// Queues a bulk IN of `length` bytes (a multiple of the max packet size). One per endpoint at a time.
    virtual bool submitIn(uint8_t endpoint, size_t length) = 0;
    /// Copies `data` and queues it as one bulk OUT transfer. One per endpoint at a time.
    virtual bool submitOut(uint8_t endpoint, std::span<const uint8_t> data) = 0;
    /// The largest `data` one submitOut takes.
    virtual size_t maxOutTransfer() const = 0;
};

}  // namespace printer
