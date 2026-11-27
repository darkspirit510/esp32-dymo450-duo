#pragma once

#include <array>
#include <cstddef>
#include <cstdint>
#include <span>

#include "printer/UsbTransport.h"
#include "usb/usb_host.h"

namespace printer_usb {

/// The thin real UsbTransport over esp-usb's `usb_host` client API. It opens only the 450 Duo
/// (VID:PID 0922:0023), claims both printer interfaces, and has one preallocated transfer per endpoint.
/// It never halts, flushes or clears an endpoint and never cancels a transfer (driver rules 1 and 5).
///
/// `usb_host_install` and the library's daemon loop belong to the shell that owns the USB task.
class UsbHostTransport : public printer::UsbTransport {
public:
    static constexpr uint16_t kVendorId = 0x0922;
    static constexpr uint16_t kProductId = 0x0023;
    static constexpr uint8_t kLabelInterface = 0;
    static constexpr uint8_t kTapeInterface = 1;
    static constexpr size_t kOutTransferBytes = 4096;
    static constexpr size_t kInTransferBytes = 64;

    UsbHostTransport() = default;
    ~UsbHostTransport() override;
    UsbHostTransport(const UsbHostTransport&) = delete;
    UsbHostTransport& operator=(const UsbHostTransport&) = delete;

    /// Registers the client; `usb_host_install` must have run.
    esp_err_t start();
    /// Delivers client events and transfer callbacks; the USB task calls this in its loop.
    esp_err_t handleEvents(TickType_t timeout);

    // UsbTransport
    void setListener(printer::UsbTransportListener* listener) override;
    std::span<const uint8_t> configDescriptor() const override;
    bool submitClearHalt(uint8_t endpoint) override;
    bool submitIn(uint8_t endpoint, size_t length) override;
    bool submitOut(uint8_t endpoint, std::span<const uint8_t> data) override;
    size_t maxOutTransfer() const override;

private:
    struct Pipe {
        uint8_t endpoint = 0;
        usb_transfer_t* transfer = nullptr;
    };

    static void clientEvent(const usb_host_client_event_msg_t* message, void* arg);
    static void transferDone(usb_transfer_t* transfer);
    static printer::TransferStatus statusOf(const usb_transfer_t* transfer);

    void onNewDevice(uint8_t address);
    void onDeviceGone(usb_device_handle_t device);
    void onTransferDone(usb_transfer_t* transfer);
    usb_transfer_t* transferFor(uint8_t endpoint, size_t size);
    bool prepare(usb_transfer_t* transfer, uint8_t endpoint, size_t length);

    printer::UsbTransportListener* listener_ = nullptr;
    usb_host_client_handle_t client_ = nullptr;
    usb_device_handle_t device_ = nullptr;
    const usb_config_desc_t* config_ = nullptr;
    usb_transfer_t* control_ = nullptr;
    uint8_t controlEndpoint_ = 0;
    std::array<Pipe, 4> pipes_{};
};

}  // namespace printer_usb
