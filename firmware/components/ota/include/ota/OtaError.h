#pragma once

namespace ota {

/// Why an update or an update check did not happen. The API sends each as its error code.
enum class OtaError {
    /// `busy`: a job waits or runs, or another update is running.
    Busy,
    /// `ota-wrong-image`: not an app image of this project for this chip.
    WrongImage,
    /// `too-large`: larger than an app slot.
    TooLarge,
    /// `ota-verify-failed`: esp_ota_end() found a checksum or SHA-256 mismatch.
    VerifyFailed,
    /// `ota-no-internet`: GitHub could not be reached, or answered with an error.
    NoInternet,
    /// `ota-download-failed`: the download broke off or could not be written.
    DownloadFailed,
    /// `bad-request`: the upload broke off, or Install with no known release.
    BadRequest,
};

}  // namespace ota
