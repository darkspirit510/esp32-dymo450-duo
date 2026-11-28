#include "network/ScanList.h"

#include <algorithm>

namespace network {

ScanList::ScanList(
    std::span<const ScannedNetwork> scanned
) {
    for (const auto& network : scanned) {
        if (network.ssid.empty()) {
            continue;
        }
        const auto seen = std::find_if(networks_.begin(), networks_.end(),
                                       [&](const ScannedNetwork& listed) { return listed.ssid == network.ssid; });
        if (seen == networks_.end()) {
            networks_.push_back(network);
        } else if (network.rssi > seen->rssi) {
            *seen = network;
        }
    }
    std::stable_sort(networks_.begin(), networks_.end(),
                     [](const ScannedNetwork& a, const ScannedNetwork& b) { return a.rssi > b.rssi; });
}

int ScanList::bars(int8_t rssi) {
    if (rssi >= -60) {
        return 4;
    }
    if (rssi >= -70) {
        return 3;
    }
    if (rssi >= -80) {
        return 2;
    }
    return 1;
}

const std::vector<ScannedNetwork>& ScanList::networks() const {
    return networks_;
}

}  // namespace network
