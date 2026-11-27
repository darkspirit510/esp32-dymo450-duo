#pragma once

#include <cstdint>
#include <span>

#include "printer/TransferStatus.h"

namespace printer {

/// Events from a UsbTransport. They arrive on the task that pumps the transport's events.
class UsbTransportListener {
public:
    virtual ~UsbTransportListener() = default;

    /// The 450 Duo is attached, both interfaces claimed; its configuration descriptor is readable.
    virtual void onAttached() = 0;
    virtual void onDetached() = 0;
    virtual void onClearHaltDone(uint8_t endpoint, TransferStatus status) = 0;
    /// `data` is only valid during the call.
    virtual void onInDone(uint8_t endpoint, TransferStatus status, std::span<const uint8_t> data) = 0;
    virtual void onOutDone(uint8_t endpoint, TransferStatus status) = 0;
};

}  // namespace printer
