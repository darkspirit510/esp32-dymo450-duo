#include "settings/HostnameSetting.h"

namespace settings {

namespace {

constexpr size_t kMaxLength = 63;

bool isLabelCharacter(char c) {
    return (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c == '-';
}

}  // namespace

HostnameSetting::HostnameSetting(
    HostnameStore& store
)
    : store_(store), current_(kDefault) {
    const auto stored = store_.load();
    if (stored && isValid(*stored)) {
        current_ = *stored;
    }
}

bool HostnameSetting::isValid(std::string_view hostname) {
    if (hostname.empty() || hostname.size() > kMaxLength) {
        return false;
    }
    if (hostname.front() == '-' || hostname.back() == '-') {
        return false;
    }
    for (const char c : hostname) {
        if (!isLabelCharacter(c)) {
            return false;
        }
    }
    return true;
}

std::string HostnameSetting::current() const {
    const std::lock_guard<std::mutex> lock(mutex_);
    return current_;
}

bool HostnameSetting::set(const std::string& hostname) {
    if (!isValid(hostname)) {
        return false;
    }
    HostnameListener* listener = nullptr;
    {
        const std::lock_guard<std::mutex> lock(mutex_);
        current_ = hostname;
        store_.save(hostname);
        listener = listener_;
    }
    if (listener != nullptr) {
        listener->onHostnameChanged(hostname);
    }
    return true;
}

void HostnameSetting::setListener(HostnameListener* listener) {
    const std::lock_guard<std::mutex> lock(mutex_);
    listener_ = listener;
}

}  // namespace settings
