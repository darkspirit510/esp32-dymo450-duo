#include "printer_usb/UsbHostTransport.h"

#include <algorithm>
#include <cstring>

#include "esp_log.h"

namespace printer_usb {

namespace {

constexpr const char* kTag = "usb";
constexpr uint8_t kDirectionIn = 0x80;
constexpr uint16_t kFeatureEndpointHalt = 0;
constexpr int kMaxEventMessages = 5;

}  // namespace

UsbHostTransport::~UsbHostTransport() {
    for (Pipe& pipe : pipes_) {
        if (pipe.transfer != nullptr) {
            usb_host_transfer_free(pipe.transfer);
        }
    }
    if (control_ != nullptr) {
        usb_host_transfer_free(control_);
    }
}

esp_err_t UsbHostTransport::start() {
    usb_host_client_config_t config{};
    config.is_synchronous = false;
    config.max_num_event_msg = kMaxEventMessages;
    config.async.client_event_callback = &UsbHostTransport::clientEvent;
    config.async.callback_arg = this;
    return usb_host_client_register(&config, &client_);
}

esp_err_t UsbHostTransport::handleEvents(TickType_t timeout) {
    return usb_host_client_handle_events(client_, timeout);
}

void UsbHostTransport::setListener(printer::UsbTransportListener* listener) {
    listener_ = listener;
}

std::span<const uint8_t> UsbHostTransport::configDescriptor() const {
    if (device_ == nullptr || config_ == nullptr) {
        return {};
    }
    return {reinterpret_cast<const uint8_t*>(config_), config_->wTotalLength};
}

bool UsbHostTransport::submitClearHalt(uint8_t endpoint) {
    if (device_ == nullptr) {
        return false;
    }
    if (control_ == nullptr && usb_host_transfer_alloc(sizeof(usb_setup_packet_t), 0, &control_) != ESP_OK) {
        return false;
    }
    auto* setup = reinterpret_cast<usb_setup_packet_t*>(control_->data_buffer);
    USB_SETUP_PACKET_INIT_CLEAR_EP_FEATURE(setup, endpoint, kFeatureEndpointHalt);
    if (!prepare(control_, 0, sizeof(usb_setup_packet_t))) {
        return false;
    }
    controlEndpoint_ = endpoint;
    return usb_host_transfer_submit_control(client_, control_) == ESP_OK;
}

bool UsbHostTransport::submitIn(uint8_t endpoint, size_t length) {
    if (device_ == nullptr) {
        return false;
    }
    usb_transfer_t* transfer = transferFor(endpoint, std::max(length, kInTransferBytes));
    if (transfer == nullptr || !prepare(transfer, endpoint, length)) {
        return false;
    }
    return usb_host_transfer_submit(transfer) == ESP_OK;
}

bool UsbHostTransport::submitOut(uint8_t endpoint, std::span<const uint8_t> data) {
    if (device_ == nullptr || data.size() > kOutTransferBytes) {
        return false;
    }
    usb_transfer_t* transfer = transferFor(endpoint, kOutTransferBytes);
    if (transfer == nullptr || !prepare(transfer, endpoint, data.size())) {
        return false;
    }
    std::memcpy(transfer->data_buffer, data.data(), data.size());
    return usb_host_transfer_submit(transfer) == ESP_OK;
}

size_t UsbHostTransport::maxOutTransfer() const {
    return kOutTransferBytes;
}

void UsbHostTransport::clientEvent(const usb_host_client_event_msg_t* message, void* arg) {
    auto* self = static_cast<UsbHostTransport*>(arg);
    if (message->event == USB_HOST_CLIENT_EVENT_NEW_DEV) {
        self->onNewDevice(message->new_dev.address);
    } else if (message->event == USB_HOST_CLIENT_EVENT_DEV_GONE) {
        self->onDeviceGone(message->dev_gone.dev_hdl);
    }
}

void UsbHostTransport::transferDone(usb_transfer_t* transfer) {
    static_cast<UsbHostTransport*>(transfer->context)->onTransferDone(transfer);
}

printer::TransferStatus UsbHostTransport::statusOf(const usb_transfer_t* transfer) {
    if (transfer->status == USB_TRANSFER_STATUS_COMPLETED) {
        return printer::TransferStatus::Completed;
    }
    if (transfer->status == USB_TRANSFER_STATUS_NO_DEVICE) {
        return printer::TransferStatus::NoDevice;
    }
    return printer::TransferStatus::Failed;
}

void UsbHostTransport::onNewDevice(uint8_t address) {
    if (device_ != nullptr) {
        return;
    }
    usb_device_handle_t device = nullptr;
    if (usb_host_device_open(client_, address, &device) != ESP_OK) {
        return;
    }
    const usb_device_desc_t* descriptor = nullptr;
    if (usb_host_get_device_descriptor(device, &descriptor) != ESP_OK || descriptor->idVendor != kVendorId ||
        descriptor->idProduct != kProductId) {
        usb_host_device_close(client_, device);
        return;
    }
    const usb_config_desc_t* config = nullptr;
    if (usb_host_get_active_config_descriptor(device, &config) != ESP_OK) {
        usb_host_device_close(client_, device);
        return;
    }
    if (usb_host_interface_claim(client_, device, kLabelInterface, 0) != ESP_OK) {
        usb_host_device_close(client_, device);
        return;
    }
    if (usb_host_interface_claim(client_, device, kTapeInterface, 0) != ESP_OK) {
        usb_host_interface_release(client_, device, kLabelInterface);
        usb_host_device_close(client_, device);
        return;
    }
    device_ = device;
    config_ = config;
    ESP_LOGI(kTag, "opened the 450 Duo at address %u", address);
    if (listener_ != nullptr) {
        listener_->onAttached();
    }
}

void UsbHostTransport::onDeviceGone(usb_device_handle_t device) {
    if (device == nullptr || device != device_) {
        return;
    }
    // Every pending transfer has completed with NO_DEVICE by now, so the interfaces can be released.
    usb_host_interface_release(client_, device_, kLabelInterface);
    usb_host_interface_release(client_, device_, kTapeInterface);
    usb_host_device_close(client_, device_);
    device_ = nullptr;
    config_ = nullptr;
    // The next device may use other endpoint addresses, so no transfer stays bound to this one's.
    for (Pipe& pipe : pipes_) {
        if (pipe.transfer != nullptr) {
            usb_host_transfer_free(pipe.transfer);
        }
        pipe = Pipe{};
    }
    ESP_LOGI(kTag, "the 450 Duo is gone");
    if (listener_ != nullptr) {
        listener_->onDetached();
    }
}

void UsbHostTransport::onTransferDone(usb_transfer_t* transfer) {
    if (listener_ == nullptr) {
        return;
    }
    const printer::TransferStatus status = statusOf(transfer);
    if (transfer == control_) {
        listener_->onClearHaltDone(controlEndpoint_, status);
        return;
    }
    const uint8_t endpoint = transfer->bEndpointAddress;
    if ((endpoint & kDirectionIn) != 0) {
        const size_t received = transfer->actual_num_bytes > 0 ? static_cast<size_t>(transfer->actual_num_bytes) : 0;
        listener_->onInDone(endpoint, status, {transfer->data_buffer, received});
        return;
    }
    listener_->onOutDone(endpoint, status);
}

usb_transfer_t* UsbHostTransport::transferFor(uint8_t endpoint, size_t size) {
    for (Pipe& pipe : pipes_) {
        if (pipe.transfer != nullptr && pipe.endpoint == endpoint) {
            return pipe.transfer;
        }
    }
    for (Pipe& pipe : pipes_) {
        if (pipe.transfer == nullptr) {
            if (usb_host_transfer_alloc(size, 0, &pipe.transfer) != ESP_OK) {
                pipe.transfer = nullptr;
                return nullptr;
            }
            pipe.endpoint = endpoint;
            return pipe.transfer;
        }
    }
    ESP_LOGE(kTag, "no transfer left for endpoint 0x%02x", endpoint);
    return nullptr;
}

bool UsbHostTransport::prepare(usb_transfer_t* transfer, uint8_t endpoint, size_t length) {
    if (length > transfer->data_buffer_size) {
        return false;
    }
    transfer->num_bytes = static_cast<int>(length);
    transfer->device_handle = device_;
    transfer->bEndpointAddress = endpoint;
    transfer->callback = &UsbHostTransport::transferDone;
    transfer->context = this;
    transfer->timeout_ms = 0;
    return true;
}

}  // namespace printer_usb
