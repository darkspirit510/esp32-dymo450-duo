#pragma once

#include <vector>

#include "network/ScannedNetwork.h"
#include "network/SetupStation.h"
#include "network/WifiCredentials.h"

/// The radio as the Setup portal sees it: scans answer with `nextScan`, joins are only recorded.
class RecordingSetupStation : public network::SetupStation {
public:
    std::vector<network::ScannedNetwork> scan() override {
        scans++;
        return nextScan;
    }

    void connect(const network::WifiCredentials& credentials) override {
        joins.push_back(credentials);
    }

    std::vector<network::ScannedNetwork> nextScan;
    int scans = 0;
    std::vector<network::WifiCredentials> joins;
};
