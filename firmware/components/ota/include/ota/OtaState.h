#pragma once

namespace ota {

/// `ota.state` in the status poll.
enum class OtaState {
    Idle,
    Downloading,
    Verifying,
    Restarting,
};

}  // namespace ota
