#pragma once

#include "printer/JobStatus.h"
#include "printer/PrintRequest.h"

namespace printer {

/// Told once when a job ends (done, failed or cancelled). The seam for the Job history and
/// Last printed Media, which later slices hook in here.
class JobObserver {
public:
    virtual ~JobObserver() = default;

    virtual void onJobEnded(const JobStatus& status, const PrintRequest& request) = 0;
};

}  // namespace printer
