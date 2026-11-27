#pragma once

#include <vector>

#include "printer/JobObserver.h"

/// Records every job end the runner reports.
class RecordingObserver : public printer::JobObserver {
public:
    void onJobEnded(const printer::JobStatus& status, const printer::PrintRequest& request) override {
        ended.push_back(status);
        media.push_back(request.media);
    }

    std::vector<printer::JobStatus> ended;
    std::vector<std::string> media;
};
