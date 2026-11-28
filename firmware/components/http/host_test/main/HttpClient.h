#pragma once

#include <arpa/inet.h>
#include <netinet/in.h>
#include <sys/socket.h>
#include <unistd.h>

#include <cerrno>
#include <cstdint>
#include <cstdlib>
#include <string>
#include <vector>

#include "freertos/FreeRTOS.h"
#include "freertos/task.h"

/// One HTTP/1.1 exchange with the server on 127.0.0.1, over a real socket.
///
/// The FreeRTOS linux port runs one task at a time, so the client never blocks in a syscall: it polls with
/// MSG_DONTWAIT and yields to the server task between tries.
class HttpClient {
public:
    struct Response {
        int status = 0;
        std::string headers;
        std::string body;
    };

    explicit HttpClient(
        uint16_t port
    )
        : port_(port) {}

    Response exchange(const std::string& method, const std::string& target, const std::vector<uint8_t>& body = {}) {
        const int fd = socket(AF_INET, SOCK_STREAM, 0);
        sockaddr_in address{};
        address.sin_family = AF_INET;
        address.sin_port = htons(port_);
        address.sin_addr.s_addr = htonl(INADDR_LOOPBACK);
        while (connect(fd, reinterpret_cast<sockaddr*>(&address), sizeof(address)) != 0) {
            if (errno != EINTR) {
                close(fd);
                return {};
            }
        }
        std::string request = method + " " + target + " HTTP/1.1\r\nHost: dymo\r\n";
        if (method != "GET") {
            const char* type = method == "PUT" ? "application/json" : "application/octet-stream";
            request += std::string("Content-Type: ") + type + "\r\nContent-Length: " + std::to_string(body.size()) +
                       "\r\n";
        }
        request += "\r\n";
        request.append(body.begin(), body.end());
        sendAll(fd, request);
        Response response = receive(fd);
        close(fd);
        return response;
    }

private:
    static constexpr int kTries = 5000;

    static void sendAll(int fd, const std::string& bytes) {
        size_t sent = 0;
        for (int tries = 0; sent < bytes.size() && tries < kTries; tries++) {
            const ssize_t count = ::send(fd, bytes.data() + sent, bytes.size() - sent, MSG_DONTWAIT | MSG_NOSIGNAL);
            if (count > 0) {
                sent += static_cast<size_t>(count);
            } else {
                vTaskDelay(1);
            }
        }
    }

    static Response receive(int fd) {
        std::string raw;
        char buffer[1024];
        for (int tries = 0; tries < kTries; tries++) {
            const ssize_t count = recv(fd, buffer, sizeof(buffer), MSG_DONTWAIT);
            if (count > 0) {
                raw.append(buffer, static_cast<size_t>(count));
                if (complete(raw)) {
                    break;
                }
            } else if (count == 0) {
                break;
            } else {
                vTaskDelay(1);
            }
        }
        Response response;
        const size_t end = raw.find("\r\n\r\n");
        if (end == std::string::npos || raw.size() < 12) {
            return response;
        }
        response.status = std::atoi(raw.substr(9, 3).c_str());
        response.headers = raw.substr(0, end);
        response.body = raw.substr(end + 4);
        return response;
    }

    /// Headers and as many body bytes as Content-Length says.
    static bool complete(const std::string& raw) {
        const size_t end = raw.find("\r\n\r\n");
        if (end == std::string::npos) {
            return false;
        }
        const size_t field = raw.find("Content-Length: ");
        if (field == std::string::npos || field > end) {
            return true;
        }
        const size_t length = std::strtoul(raw.c_str() + field + 16, nullptr, 10);
        return raw.size() >= end + 4 + length;
    }

    uint16_t port_;
};
