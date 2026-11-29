#include "settings/NtpServerSetting.h"

namespace settings {

namespace {

constexpr size_t kMaxName = 253;
constexpr size_t kMaxLabel = 63;
constexpr size_t kIpv4Parts = 4;
constexpr int kMaxOctet = 255;

bool isDigit(char c) {
    return c >= '0' && c <= '9';
}

bool isLabelCharacter(char c) {
    return (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || isDigit(c) || c == '-';
}

bool isLabel(std::string_view label) {
    if (label.empty() || label.size() > kMaxLabel) {
        return false;
    }
    if (label.front() == '-' || label.back() == '-') {
        return false;
    }
    for (const char c : label) {
        if (!isLabelCharacter(c)) {
            return false;
        }
    }
    return true;
}

bool allDigitsAndDots(std::string_view name) {
    for (const char c : name) {
        if (!isDigit(c) && c != '.') {
            return false;
        }
    }
    return true;
}

/// 0–255 in plain digits, without leading zeros.
bool isOctet(std::string_view part) {
    if (part.empty() || part.size() > 3 || (part.size() > 1 && part.front() == '0')) {
        return false;
    }
    int value = 0;
    for (const char c : part) {
        value = value * 10 + (c - '0');
    }
    return value <= kMaxOctet;
}

/// Calls `check` on each dot-separated part; false as soon as one fails. Counts the parts into `count`.
template <typename Check>
bool everyPart(std::string_view name, size_t& count, Check check) {
    count = 0;
    while (true) {
        const size_t dot = name.find('.');
        count++;
        if (!check(name.substr(0, dot))) {
            return false;
        }
        if (dot == std::string_view::npos) {
            return true;
        }
        name.remove_prefix(dot + 1);
    }
}

}  // namespace

NtpServerSetting::NtpServerSetting(
    NtpServerStore& store
)
    : store_(store) {
    const auto stored = store_.load();
    if (stored && isValid(*stored)) {
        configured_ = *stored;
    }
}

bool NtpServerSetting::isValid(std::string_view server) {
    if (server.empty()) {
        return true;
    }
    if (server.size() > kMaxName) {
        return false;
    }
    size_t parts = 0;
    if (allDigitsAndDots(server)) {
        return everyPart(server, parts, isOctet) && parts == kIpv4Parts;
    }
    return everyPart(server, parts, isLabel);
}

std::string NtpServerSetting::configured() const {
    const std::lock_guard<std::mutex> lock(mutex_);
    return configured_;
}

std::string NtpServerSetting::serverInUse(const std::optional<std::string>& dhcpServer) const {
    const std::lock_guard<std::mutex> lock(mutex_);
    if (!configured_.empty()) {
        return configured_;
    }
    if (dhcpServer && !dhcpServer->empty()) {
        return *dhcpServer;
    }
    return kFallback;
}

bool NtpServerSetting::set(const std::string& server) {
    if (!isValid(server)) {
        return false;
    }
    NtpServerListener* listener = nullptr;
    {
        const std::lock_guard<std::mutex> lock(mutex_);
        configured_ = server;
        store_.save(server);
        listener = listener_;
    }
    if (listener != nullptr) {
        listener->onNtpServerChanged(server);
    }
    return true;
}

void NtpServerSetting::setListener(NtpServerListener* listener) {
    const std::lock_guard<std::mutex> lock(mutex_);
    listener_ = listener;
}

}  // namespace settings
