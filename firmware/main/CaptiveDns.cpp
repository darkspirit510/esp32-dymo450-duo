#include "CaptiveDns.h"

#include <array>
#include <cstdint>

#include "esp_log.h"
#include "freertos/FreeRTOS.h"
#include "freertos/task.h"
#include "lwip/sockets.h"
#include "network/DnsResponder.h"

namespace {

constexpr const char* kTag = "dns";
constexpr uint16_t kPort = 53;
/// The access point's address, as SetupPortal::kAddress.
constexpr std::array<uint8_t, 4> kAddress = {192, 168, 4, 1};
/// Plain DNS over UDP stays within 512 bytes.
constexpr size_t kMaxPacket = 512;

}  // namespace

esp_err_t CaptiveDns::start() {
    running_ = true;
    if (xTaskCreate(&CaptiveDns::run, "captive_dns", 4096, this, 4, nullptr) != pdPASS) {
        running_ = false;
        return ESP_ERR_NO_MEM;
    }
    return ESP_OK;
}

void CaptiveDns::stop() {
    running_ = false;
}

void CaptiveDns::run(void* self) {
    auto* dns = static_cast<CaptiveDns*>(self);
    const int fd = socket(AF_INET, SOCK_DGRAM, IPPROTO_UDP);
    sockaddr_in address{};
    address.sin_family = AF_INET;
    address.sin_port = htons(kPort);
    address.sin_addr.s_addr = htonl(INADDR_ANY);
    if (fd < 0 || bind(fd, reinterpret_cast<sockaddr*>(&address), sizeof(address)) != 0) {
        ESP_LOGE(kTag, "could not open port 53");
        if (fd >= 0) {
            close(fd);
        }
        vTaskDelete(nullptr);
        return;
    }
    // Wake up every second to notice stop().
    timeval timeout{.tv_sec = 1, .tv_usec = 0};
    setsockopt(fd, SOL_SOCKET, SO_RCVTIMEO, &timeout, sizeof(timeout));
    ESP_LOGI(kTag, "answering every name with the access point");

    std::array<uint8_t, kMaxPacket> packet{};
    while (dns->running_) {
        sockaddr_in from{};
        socklen_t fromLength = sizeof(from);
        const int length =
            recvfrom(fd, packet.data(), packet.size(), 0, reinterpret_cast<sockaddr*>(&from), &fromLength);
        if (length <= 0) {
            continue;
        }
        const auto reply =
            network::DnsResponder::answer(std::span<const uint8_t>(packet.data(), static_cast<size_t>(length)), kAddress);
        if (reply) {
            sendto(fd, reply->data(), reply->size(), 0, reinterpret_cast<sockaddr*>(&from), fromLength);
        }
    }
    close(fd);
    ESP_LOGI(kTag, "stopped");
    vTaskDelete(nullptr);
}
