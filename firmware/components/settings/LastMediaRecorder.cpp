#include "settings/LastMediaRecorder.h"

namespace settings {

LastMediaRecorder::LastMediaRecorder(
    LastMediaStore& store
)
    : store_(store), current_(store.load()) {}

const LastMedia& LastMediaRecorder::current() const {
    return current_;
}

void LastMediaRecorder::onJobEnded(const printer::JobStatus& status, const printer::PrintRequest& request) {
    if (status.copiesSent == 0) {
        return;
    }
    if (request.printer == printer::Printer::Tape) {
        current_.tape = LastMedia::Tape{request.media, request.tapeType};
    } else {
        current_.label = request.media;
    }
    current_.latest = request.printer;
    store_.save(current_);
}

}  // namespace settings
