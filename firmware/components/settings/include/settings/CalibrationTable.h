#pragma once

#include <expected>
#include <mutex>
#include <optional>
#include <string>
#include <string_view>

#include "printer/CalibrationLookup.h"
#include "printer/CalibrationOffset.h"
#include "printer/Printer.h"
#include "settings/CalibrationOffsets.h"
#include "settings/CalibrationRefusal.h"
#include "settings/CalibrationStore.h"

namespace settings {

/// The Calibration offsets, a Device setting: one per Media slug, in whole dots, 0/0 for a Media never
/// calibrated. The ESP32 has no catalogue, so the printer comes from the slug's prefix: `tape-` (180 dpi, across
/// only) or `paper-` (300 dpi). The HTTP server writes it and the job runner reads it, so every call takes a mutex.
class CalibrationTable : public printer::CalibrationLookup {
public:
    /// ±3.0 mm at 180 dpi, rounded to the nearest dot.
    static constexpr int16_t kMaxTapeDots = 21;
    /// ±3.0 mm at 300 dpi, rounded to the nearest dot.
    static constexpr int16_t kMaxPaperDots = 35;

    /// Loads what is stored, skipping entries that are no longer valid.
    explicit CalibrationTable(
        CalibrationStore& store
    );

    /// The printer of a well-formed slug: `tape-` or `paper-`, then `a–z 0–9 -`, at most 32 characters.
    static std::optional<printer::Printer> printerOf(std::string_view media);

    /// Saves one Media's offset; 0/0 resets it. Nothing changes when it is refused.
    std::expected<void, CalibrationRefusal> set(const std::string& media, printer::CalibrationOffset offset);
    /// Every calibrated Media.
    CalibrationOffsets all() const;

    // CalibrationLookup
    printer::CalibrationOffset offsetFor(const std::string& media) const override;

private:
    static std::optional<CalibrationRefusal> check(std::string_view media, printer::CalibrationOffset offset);

    CalibrationStore& store_;
    CalibrationOffsets offsets_;
    mutable std::mutex mutex_;
};

}  // namespace settings
