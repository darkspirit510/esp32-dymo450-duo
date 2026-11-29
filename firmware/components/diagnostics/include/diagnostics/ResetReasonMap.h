#pragma once

#include "diagnostics/ResetReason.h"
#include "esp_system.h"

namespace diagnostics {

/// `esp_reset_reason()` onto the API's fixed list.
class ResetReasonMap {
public:
    /// A reason a later ESP-IDF adds maps to Unknown until it gets a name.
    static ResetReason from(esp_reset_reason_t reason);
};

}  // namespace diagnostics
