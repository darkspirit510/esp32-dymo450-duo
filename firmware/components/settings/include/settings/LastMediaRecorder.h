#pragma once

#include "printer/JobObserver.h"
#include "settings/LastMedia.h"
#include "settings/LastMediaStore.h"

namespace settings {

/// Writes the Last printed Media from each job that printed at least one copy: `done`, or `cancelled` /
/// `failed` after a copy. A job that never sent a copy records nothing. Test-pattern jobs count like any other.
class LastMediaRecorder : public printer::JobObserver {
public:
    /// Loads what is stored.
    explicit LastMediaRecorder(
        LastMediaStore& store
    );

    const LastMedia& current() const;

    // JobObserver
    void onJobEnded(const printer::JobStatus& status, const printer::PrintRequest& request) override;

private:
    LastMediaStore& store_;
    LastMedia current_;
};

}  // namespace settings
