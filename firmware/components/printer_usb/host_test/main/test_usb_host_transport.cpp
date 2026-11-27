#include <cstdint>
#include <cstdlib>
#include <cstring>
#include <vector>

#include "RecordingTransportListener.h"
#include "printer_usb/UsbHostTransport.h"
#include "unity.h"

extern "C" {
#include "Mockusb_host.h"
}

using printer::TransferStatus;
using printer_usb::UsbHostTransport;

namespace {

constexpr uint8_t kAddress = 1;

const uint8_t kConfigBytes[] = {
    0x09, 0x02, 0x37, 0x00, 0x02, 0x01, 0x00, 0xc0, 0x01,
    0x09, 0x04, 0x00, 0x00, 0x02, 0x07, 0x01, 0x02, 0x00,
    0x07, 0x05, 0x82, 0x02, 0x40, 0x00, 0x00,
    0x07, 0x05, 0x02, 0x02, 0x40, 0x00, 0x00,
    0x09, 0x04, 0x01, 0x00, 0x02, 0x07, 0x01, 0x02, 0x00,
    0x07, 0x05, 0x85, 0x02, 0x40, 0x00, 0x00,
    0x07, 0x05, 0x05, 0x02, 0x40, 0x00, 0x00,
};

usb_host_client_handle_t const kClient = reinterpret_cast<usb_host_client_handle_t>(0x1000);
usb_device_handle_t const kDevice = reinterpret_cast<usb_device_handle_t>(0x2000);

usb_host_client_event_cb_t eventCallback = nullptr;
void* eventArg = nullptr;
std::vector<usb_transfer_t*> allocated;
std::vector<usb_transfer_t*> submitted;
int freed = 0;

esp_err_t registerStub(const usb_host_client_config_t* config, usb_host_client_handle_t* client, int calls) {
    (void)calls;
    TEST_ASSERT_FALSE(config->is_synchronous);
    eventCallback = config->async.client_event_callback;
    eventArg = config->async.callback_arg;
    *client = kClient;
    return ESP_OK;
}

esp_err_t allocStub(size_t size, int isocPackets, usb_transfer_t** transfer, int calls) {
    (void)isocPackets;
    (void)calls;
    auto* made = static_cast<usb_transfer_t*>(std::calloc(1, sizeof(usb_transfer_t)));
    uint8_t* buffer = static_cast<uint8_t*>(std::calloc(1, size));
    std::memcpy(const_cast<uint8_t**>(&made->data_buffer), &buffer, sizeof(buffer));
    std::memcpy(const_cast<size_t*>(&made->data_buffer_size), &size, sizeof(size));
    allocated.push_back(made);
    *transfer = made;
    return ESP_OK;
}

esp_err_t freeStub(usb_transfer_t* transfer, int calls) {
    (void)calls;
    freed++;
    std::free(transfer->data_buffer);
    std::free(transfer);
    return ESP_OK;
}

esp_err_t submitStub(usb_transfer_t* transfer, int calls) {
    (void)calls;
    submitted.push_back(transfer);
    return ESP_OK;
}

esp_err_t submitControlStub(usb_host_client_handle_t client, usb_transfer_t* transfer, int calls) {
    (void)calls;
    TEST_ASSERT_EQUAL_PTR(kClient, client);
    submitted.push_back(transfer);
    return ESP_OK;
}

usb_device_desc_t deviceDescriptor(uint16_t vendor, uint16_t product) {
    usb_device_desc_t descriptor{};
    descriptor.bLength = sizeof(usb_device_desc_t);
    descriptor.bDescriptorType = 0x01;
    descriptor.idVendor = vendor;
    descriptor.idProduct = product;
    return descriptor;
}

const usb_config_desc_t* configDescriptor() {
    return reinterpret_cast<const usb_config_desc_t*>(kConfigBytes);
}

void sendClientEvent(usb_host_client_event_t event, uint8_t address, usb_device_handle_t device) {
    usb_host_client_event_msg_t message{};
    message.event = event;
    if (event == USB_HOST_CLIENT_EVENT_NEW_DEV) {
        message.new_dev.address = address;
    } else {
        message.dev_gone.dev_hdl = device;
    }
    eventCallback(&message, eventArg);
}

void complete(usb_transfer_t* transfer, usb_transfer_status_t status, std::vector<uint8_t> data) {
    transfer->status = status;
    transfer->actual_num_bytes = static_cast<int>(data.size());
    if (!data.empty()) {
        std::memcpy(transfer->data_buffer, data.data(), data.size());
    }
    transfer->callback(transfer);
}

void startTransport(UsbHostTransport& transport, RecordingTransportListener& listener) {
    transport.setListener(&listener);
    usb_host_client_register_Stub(registerStub);
    TEST_ASSERT_EQUAL(ESP_OK, transport.start());
}

void attachDuo(UsbHostTransport& transport, RecordingTransportListener& listener) {
    startTransport(transport, listener);
    static usb_device_desc_t duo = deviceDescriptor(0x0922, 0x0023);
    static const usb_device_desc_t* duoPointer = &duo;
    static const usb_config_desc_t* configPointer = configDescriptor();
    static usb_device_handle_t device = kDevice;
    usb_host_device_open_ExpectAndReturn(kClient, kAddress, nullptr, ESP_OK);
    usb_host_device_open_IgnoreArg_dev_hdl_ret();
    usb_host_device_open_ReturnThruPtr_dev_hdl_ret(&device);
    usb_host_get_device_descriptor_ExpectAndReturn(kDevice, nullptr, ESP_OK);
    usb_host_get_device_descriptor_IgnoreArg_device_desc();
    usb_host_get_device_descriptor_ReturnThruPtr_device_desc(&duoPointer);
    usb_host_get_active_config_descriptor_ExpectAndReturn(kDevice, nullptr, ESP_OK);
    usb_host_get_active_config_descriptor_IgnoreArg_config_desc();
    usb_host_get_active_config_descriptor_ReturnThruPtr_config_desc(&configPointer);
    usb_host_interface_claim_ExpectAndReturn(kClient, kDevice, 0, 0, ESP_OK);
    usb_host_interface_claim_ExpectAndReturn(kClient, kDevice, 1, 0, ESP_OK);

    sendClientEvent(USB_HOST_CLIENT_EVENT_NEW_DEV, kAddress, nullptr);
}

void expectTransfers() {
    usb_host_transfer_alloc_Stub(allocStub);
    usb_host_transfer_free_Stub(freeStub);
    usb_host_transfer_submit_Stub(submitStub);
    usb_host_transfer_submit_control_Stub(submitControlStub);
}

void test_start_registers_an_asynchronous_client() {
    UsbHostTransport transport;
    RecordingTransportListener listener;

    startTransport(transport, listener);

    TEST_ASSERT_NOT_NULL(eventCallback);
}

void test_handle_events_pumps_the_client() {
    UsbHostTransport transport;
    RecordingTransportListener listener;
    startTransport(transport, listener);
    usb_host_client_handle_events_ExpectAndReturn(kClient, 10, ESP_OK);

    TEST_ASSERT_EQUAL(ESP_OK, transport.handleEvents(10));
}

void test_the_450_duo_is_opened_claimed_and_announced() {
    UsbHostTransport transport;
    RecordingTransportListener listener;

    attachDuo(transport, listener);

    TEST_ASSERT_EQUAL_size_t(1, listener.events.size());
    TEST_ASSERT_EQUAL_STRING("attached", listener.events[0].kind);
    const auto bytes = transport.configDescriptor();
    TEST_ASSERT_EQUAL_size_t(sizeof(kConfigBytes), bytes.size());
    TEST_ASSERT_EQUAL_HEX8_ARRAY(kConfigBytes, bytes.data(), sizeof(kConfigBytes));
}

void test_another_device_is_closed_again() {
    UsbHostTransport transport;
    RecordingTransportListener listener;
    startTransport(transport, listener);
    static usb_device_desc_t other = deviceDescriptor(0x1234, 0x5678);
    static const usb_device_desc_t* otherPointer = &other;
    static usb_device_handle_t device = kDevice;
    usb_host_device_open_ExpectAndReturn(kClient, 3, nullptr, ESP_OK);
    usb_host_device_open_IgnoreArg_dev_hdl_ret();
    usb_host_device_open_ReturnThruPtr_dev_hdl_ret(&device);
    usb_host_get_device_descriptor_ExpectAndReturn(kDevice, nullptr, ESP_OK);
    usb_host_get_device_descriptor_IgnoreArg_device_desc();
    usb_host_get_device_descriptor_ReturnThruPtr_device_desc(&otherPointer);
    usb_host_device_close_ExpectAndReturn(kClient, kDevice, ESP_OK);

    sendClientEvent(USB_HOST_CLIENT_EVENT_NEW_DEV, 3, nullptr);

    TEST_ASSERT_EQUAL_size_t(0, listener.events.size());
    TEST_ASSERT_EQUAL_size_t(0, transport.configDescriptor().size());
}

void test_clear_halt_is_a_standard_endpoint_clear_feature_on_ep0() {
    UsbHostTransport transport;
    RecordingTransportListener listener;
    attachDuo(transport, listener);
    expectTransfers();

    TEST_ASSERT_TRUE(transport.submitClearHalt(0x85));

    TEST_ASSERT_EQUAL_size_t(1, submitted.size());
    usb_transfer_t* control = submitted[0];
    const uint8_t setup[] = {0x02, 0x01, 0x00, 0x00, 0x85, 0x00, 0x00, 0x00};
    TEST_ASSERT_EQUAL_INT(8, control->num_bytes);
    TEST_ASSERT_EQUAL_HEX8_ARRAY(setup, control->data_buffer, sizeof(setup));
    TEST_ASSERT_EQUAL_PTR(kDevice, control->device_handle);
    TEST_ASSERT_EQUAL_HEX8(0x00, control->bEndpointAddress);

    complete(control, USB_TRANSFER_STATUS_COMPLETED, {});

    TEST_ASSERT_EQUAL_size_t(2, listener.events.size());
    TEST_ASSERT_EQUAL_STRING("halt", listener.events[1].kind);
    TEST_ASSERT_EQUAL_HEX8(0x85, listener.events[1].endpoint);
    TEST_ASSERT_TRUE(listener.events[1].status == TransferStatus::Completed);
}

void test_an_in_transfer_asks_for_the_length_and_reports_the_reply() {
    UsbHostTransport transport;
    RecordingTransportListener listener;
    attachDuo(transport, listener);
    expectTransfers();

    TEST_ASSERT_TRUE(transport.submitIn(0x82, 64));

    TEST_ASSERT_EQUAL_size_t(1, submitted.size());
    usb_transfer_t* in = submitted[0];
    TEST_ASSERT_EQUAL_HEX8(0x82, in->bEndpointAddress);
    TEST_ASSERT_EQUAL_INT(64, in->num_bytes);
    TEST_ASSERT_EQUAL_PTR(kDevice, in->device_handle);

    complete(in, USB_TRANSFER_STATUS_COMPLETED, {0x03});

    const auto& event = listener.events.back();
    TEST_ASSERT_EQUAL_STRING("in", event.kind);
    TEST_ASSERT_EQUAL_HEX8(0x82, event.endpoint);
    TEST_ASSERT_TRUE(event.status == TransferStatus::Completed);
    TEST_ASSERT_EQUAL_size_t(1, event.data.size());
    TEST_ASSERT_EQUAL_HEX8(0x03, event.data[0]);
}

void test_the_in_transfer_is_reused_when_resubmitted() {
    UsbHostTransport transport;
    RecordingTransportListener listener;
    attachDuo(transport, listener);
    expectTransfers();

    transport.submitIn(0x82, 64);
    complete(submitted[0], USB_TRANSFER_STATUS_COMPLETED, {0x03});
    transport.submitIn(0x82, 64);

    TEST_ASSERT_EQUAL_size_t(2, submitted.size());
    TEST_ASSERT_EQUAL_PTR(submitted[0], submitted[1]);
    TEST_ASSERT_EQUAL_size_t(1, allocated.size());
}

void test_an_out_transfer_copies_the_bytes() {
    UsbHostTransport transport;
    RecordingTransportListener listener;
    attachDuo(transport, listener);
    expectTransfers();
    std::vector<uint8_t> bytes = {0x1b, 0x41};

    TEST_ASSERT_TRUE(transport.submitOut(0x05, bytes));
    bytes[0] = 0x00;

    usb_transfer_t* out = submitted[0];
    TEST_ASSERT_EQUAL_HEX8(0x05, out->bEndpointAddress);
    TEST_ASSERT_EQUAL_INT(2, out->num_bytes);
    const uint8_t expected[] = {0x1b, 0x41};
    TEST_ASSERT_EQUAL_HEX8_ARRAY(expected, out->data_buffer, 2);

    complete(out, USB_TRANSFER_STATUS_COMPLETED, {});

    TEST_ASSERT_EQUAL_STRING("out", listener.events.back().kind);
    TEST_ASSERT_EQUAL_HEX8(0x05, listener.events.back().endpoint);
}

void test_an_out_transfer_larger_than_the_buffer_is_refused() {
    UsbHostTransport transport;
    RecordingTransportListener listener;
    attachDuo(transport, listener);
    expectTransfers();
    const std::vector<uint8_t> bytes(UsbHostTransport::kOutTransferBytes + 1, 0x00);

    TEST_ASSERT_FALSE(transport.submitOut(0x02, bytes));
    TEST_ASSERT_EQUAL_size_t(0, submitted.size());
}

void test_transfer_failures_map_to_failed_and_no_device() {
    UsbHostTransport transport;
    RecordingTransportListener listener;
    attachDuo(transport, listener);
    expectTransfers();
    const uint8_t bytes[] = {0x1b, 0x40};

    transport.submitOut(0x02, bytes);
    complete(submitted[0], USB_TRANSFER_STATUS_STALL, {});
    transport.submitOut(0x02, bytes);
    complete(submitted[1], USB_TRANSFER_STATUS_NO_DEVICE, {});

    TEST_ASSERT_TRUE(listener.events[1].status == TransferStatus::Failed);
    TEST_ASSERT_TRUE(listener.events[2].status == TransferStatus::NoDevice);
}

void test_the_duo_going_away_releases_both_interfaces_and_closes_it() {
    UsbHostTransport transport;
    RecordingTransportListener listener;
    attachDuo(transport, listener);
    usb_host_interface_release_ExpectAndReturn(kClient, kDevice, 0, ESP_OK);
    usb_host_interface_release_ExpectAndReturn(kClient, kDevice, 1, ESP_OK);
    usb_host_device_close_ExpectAndReturn(kClient, kDevice, ESP_OK);

    sendClientEvent(USB_HOST_CLIENT_EVENT_DEV_GONE, 0, kDevice);

    TEST_ASSERT_EQUAL_STRING("detached", listener.events.back().kind);
    TEST_ASSERT_EQUAL_size_t(0, transport.configDescriptor().size());
    const uint8_t bytes[] = {0x1b, 0x41};
    TEST_ASSERT_FALSE(transport.submitOut(0x02, bytes));
    TEST_ASSERT_FALSE(transport.submitIn(0x82, 64));
    TEST_ASSERT_FALSE(transport.submitClearHalt(0x82));
}

void test_nothing_is_submitted_before_the_duo_is_attached() {
    UsbHostTransport transport;
    RecordingTransportListener listener;
    startTransport(transport, listener);
    const uint8_t bytes[] = {0x1b, 0x41};

    TEST_ASSERT_FALSE(transport.submitOut(0x02, bytes));
    TEST_ASSERT_FALSE(transport.submitIn(0x82, 64));
    TEST_ASSERT_FALSE(transport.submitClearHalt(0x82));
}

void test_an_in_longer_than_one_packet_gets_a_buffer_that_fits() {
    UsbHostTransport transport;
    RecordingTransportListener listener;
    attachDuo(transport, listener);
    expectTransfers();

    TEST_ASSERT_TRUE(transport.submitIn(0x82, 128));

    TEST_ASSERT_EQUAL_INT(128, submitted[0]->num_bytes);
    TEST_ASSERT_GREATER_OR_EQUAL_size_t(128, submitted[0]->data_buffer_size);
}

void test_going_away_frees_the_endpoint_transfers_for_the_next_device() {
    UsbHostTransport transport;
    RecordingTransportListener listener;
    attachDuo(transport, listener);
    expectTransfers();
    const uint8_t bytes[] = {0x1b, 0x41};
    transport.submitIn(0x82, 64);
    transport.submitIn(0x85, 64);
    transport.submitOut(0x02, bytes);
    transport.submitOut(0x05, bytes);
    for (usb_transfer_t* transfer : submitted) {
        complete(transfer, USB_TRANSFER_STATUS_NO_DEVICE, {});
    }
    usb_host_interface_release_ExpectAndReturn(kClient, kDevice, 0, ESP_OK);
    usb_host_interface_release_ExpectAndReturn(kClient, kDevice, 1, ESP_OK);
    usb_host_device_close_ExpectAndReturn(kClient, kDevice, ESP_OK);

    sendClientEvent(USB_HOST_CLIENT_EVENT_DEV_GONE, 0, kDevice);

    TEST_ASSERT_EQUAL_INT(4, freed);
}

}  // namespace

void setUp() {
    eventCallback = nullptr;
    eventArg = nullptr;
    allocated.clear();
    submitted.clear();
    freed = 0;
    Mockusb_host_Init();
}

void tearDown() {
    Mockusb_host_Verify();
    Mockusb_host_Destroy();
}

void runUsbHostTransportTests() {
    RUN_TEST(test_start_registers_an_asynchronous_client);
    RUN_TEST(test_handle_events_pumps_the_client);
    RUN_TEST(test_the_450_duo_is_opened_claimed_and_announced);
    RUN_TEST(test_another_device_is_closed_again);
    RUN_TEST(test_clear_halt_is_a_standard_endpoint_clear_feature_on_ep0);
    RUN_TEST(test_an_in_transfer_asks_for_the_length_and_reports_the_reply);
    RUN_TEST(test_the_in_transfer_is_reused_when_resubmitted);
    RUN_TEST(test_an_out_transfer_copies_the_bytes);
    RUN_TEST(test_an_out_transfer_larger_than_the_buffer_is_refused);
    RUN_TEST(test_transfer_failures_map_to_failed_and_no_device);
    RUN_TEST(test_the_duo_going_away_releases_both_interfaces_and_closes_it);
    RUN_TEST(test_nothing_is_submitted_before_the_duo_is_attached);
    RUN_TEST(test_an_in_longer_than_one_packet_gets_a_buffer_that_fits);
    RUN_TEST(test_going_away_frees_the_endpoint_transfers_for_the_next_device);
}
