#include "network/SetupPortal.h"

#include <cstdio>

#include "PortalForm.h"
#include "PortalPages.h"
#include "esp_log.h"

namespace network {

namespace {

constexpr const char* kTag = "portal";
constexpr size_t kMaxSsid = 32;
constexpr size_t kMinPassphrase = 8;
constexpr size_t kMaxPassphrase = 63;
/// A raw WPA key: 64 hex digits.
constexpr size_t kHexKey = 64;

bool isHexKey(std::string_view password) {
    if (password.size() != kHexKey) {
        return false;
    }
    for (const char c : password) {
        const bool hex = (c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F');
        if (!hex) {
            return false;
        }
    }
    return true;
}

/// Why the form can't be used, or empty. Never mentions the password itself.
std::string_view problemWith(const PortalForm& form) {
    if (form.ssid.empty() || form.ssid.size() > kMaxSsid) {
        return "Choose a network, or enter its name (at most 32 bytes).";
    }
    const size_t length = form.password.size();
    if (length != 0 && (length < kMinPassphrase || length > kMaxPassphrase) && !isHexKey(form.password)) {
        return "Wi-Fi passwords are 8 to 63 characters. Leave it empty for an open network.";
    }
    if (!form.hostname.empty() && !settings::HostnameSetting::isValid(form.hostname)) {
        return "Not a valid hostname: use a\xe2\x80\x93z, 0\xe2\x80\x93" "9 and -, at most 63 characters, "
               "not starting or ending with -.";
    }
    return {};
}

PortalReply redirect(int status, std::string location) {
    return {status, std::move(location), {}};
}

}  // namespace

SetupPortal::SetupPortal(
    SetupStation& station,
    settings::HostnameSetting& hostname
)
    : station_(station), hostname_(hostname) {}

std::string SetupPortal::accessPointName(const std::array<uint8_t, 6>& mac) {
    char name[sizeof("DYMO-Setup-XXXX")];
    std::snprintf(name, sizeof(name), "DYMO-Setup-%02X%02X", mac[4], mac[5]);
    return name;
}

void SetupPortal::scan() {
    // Scanning takes seconds; Wi-Fi events must not wait on the mutex meanwhile.
    const auto scanned = station_.scan();
    if (!scanned) {
        ESP_LOGW(kTag, "scan failed, keeping the networks listed");
        return;
    }
    ScanList networks(*scanned);
    ESP_LOGI(kTag, "scan found %u networks", static_cast<unsigned>(networks.networks().size()));
    const std::lock_guard<std::mutex> lock(mutex_);
    networks_ = std::move(networks);
}

PortalReply SetupPortal::form() const {
    const std::lock_guard<std::mutex> lock(mutex_);
    return formWith({}, {}, {});
}

PortalReply SetupPortal::submit(std::string_view body) {
    const PortalForm form = PortalForm::parse(body);
    {
        const std::lock_guard<std::mutex> lock(mutex_);
        const std::string_view problem = problemWith(form);
        if (!problem.empty()) {
            ESP_LOGW(kTag, "form for \"%s\" refused: %.*s", form.ssid.c_str(), static_cast<int>(problem.size()),
                     problem.data());
            PortalReply reply = formWith(problem, form.ssid, form.hostname);
            reply.status = 400;
            return reply;
        }
        join_ = Join::Connecting;
        joining_ = form.ssid;
        pendingHostname_ = form.hostname;
        connectedAtMs_.reset();
        shownAtMs_.reset();
    }
    ESP_LOGI(kTag, "joining \"%s\" (%s)", form.ssid.c_str(), form.password.empty() ? "open" : "with password");
    station_.connect(WifiCredentials{form.ssid, form.password});
    return redirect(303, "/result");
}

PortalReply SetupPortal::rescan() {
    scan();
    return redirect(303, "/");
}

PortalReply SetupPortal::result(int64_t nowMs) {
    const std::lock_guard<std::mutex> lock(mutex_);
    switch (join_) {
        case Join::None:
            return redirect(303, "/");
        case Join::Connecting:
            return {200, {}, PortalPages::connecting(joining_)};
        case Join::Failed:
            return {200, {}, PortalPages::failed(joining_)};
        case Join::Connected:
            if (!shownAtMs_) {
                shownAtMs_ = nowMs;
            }
            return {200, {}, PortalPages::connected(joining_, hostname_.current(), ip_)};
    }
    return redirect(303, "/");
}

PortalReply SetupPortal::elsewhere() const {
    return redirect(302, kPortalUrl);
}

void SetupPortal::onConnected(const std::string& ip, int64_t nowMs) {
    std::string hostname;
    {
        const std::lock_guard<std::mutex> lock(mutex_);
        ESP_LOGI(kTag, "joined \"%s\" as %s", joining_.c_str(), ip.c_str());
        join_ = Join::Connected;
        ip_ = ip;
        connectedAtMs_ = nowMs;
        hostname = std::move(pendingHostname_);
        pendingHostname_.clear();
    }
    // Outside the portal's mutex: saving announces over mDNS.
    if (!hostname.empty()) {
        hostname_.set(hostname);
    }
}

void SetupPortal::onConnectFailed() {
    const std::lock_guard<std::mutex> lock(mutex_);
    ESP_LOGW(kTag, "could not join \"%s\"", joining_.c_str());
    join_ = Join::Failed;
}

bool SetupPortal::accessPointMayStop(int64_t nowMs) const {
    const std::lock_guard<std::mutex> lock(mutex_);
    if (join_ != Join::Connected || !connectedAtMs_) {
        return false;
    }
    if (shownAtMs_ && nowMs - *shownAtMs_ >= kShownGraceMs) {
        return true;
    }
    return nowMs - *connectedAtMs_ >= kUnseenGraceMs;
}

PortalReply SetupPortal::formWith(std::string_view error, std::string_view ssid, std::string_view hostname) const {
    const std::string current = hostname_.current();
    return {200, {}, PortalPages::form(networks_, {error, ssid, hostname, current})};
}

}  // namespace network
