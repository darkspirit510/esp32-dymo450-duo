#include "http/CalibrationApi.h"

#include <cstdint>
#include <cstdlib>
#include <mutex>
#include <string>

#include "esp_log.h"
#include "http/ApiError.h"
#include "http/DesignerApi.h"
#include "http/JsonWriter.h"
#include "http/RequestBody.h"
#include "printer/MediaSlug.h"

namespace http {

namespace {

constexpr const char* kTag = "calibration";

ApiError errorOf(settings::CalibrationRefusal refusal) {
    switch (refusal) {
        case settings::CalibrationRefusal::UnknownMedia:
            return ApiError::UnknownMedia;
        case settings::CalibrationRefusal::OutOfRange:
            return ApiError::OutOfRange;
    }
    return ApiError::BadRequest;
}

bool fitsOffset(int64_t value) {
    return value >= INT16_MIN && value <= INT16_MAX;
}

}  // namespace

CalibrationApi::CalibrationApi(
    printer::PrinterCore& core,
    settings::CalibrationTable& calibration
)
    : core_(core), calibration_(calibration) {}

ApiResponse CalibrationApi::all() {
    JsonWriter json;
    json.beginObject();
    for (const auto& [media, offset] : calibration_.all()) {
        json.key(media).beginObject().key("across").number(offset.across).key("along").number(offset.along).endObject();
    }
    json.endObject();
    return {200, json.text()};
}

ApiResponse CalibrationApi::put(std::string_view media, size_t contentLength, BodyReader& body) {
    {
        const std::lock_guard<std::mutex> lock(core_.mutex());
        if (core_.runner().busy()) {
            return DesignerApi::error(ApiError::Busy);
        }
    }
    const auto fields = RequestBody::setting(contentLength, body);
    const auto across = fields ? fields->integer("across") : std::nullopt;
    const auto along = fields ? fields->integer("along") : std::nullopt;
    if (!across || !along) {
        return DesignerApi::error(ApiError::BadRequest);
    }
    if (!fitsOffset(*across) || !fitsOffset(*along)) {
        // Far beyond ±3.0 mm, whichever printer; the slug still decides unknown-media first.
        if (!printer::MediaSlug::printerOf(media)) {
            return DesignerApi::error(ApiError::UnknownMedia);
        }
        return DesignerApi::error(ApiError::OutOfRange);
    }
    printer::CalibrationOffset offset;
    offset.across = static_cast<int16_t>(*across);
    offset.along = static_cast<int16_t>(*along);
    const std::string slug(media);
    const auto saved = calibration_.set(slug, offset);
    if (!saved) {
        return DesignerApi::error(errorOf(saved.error()));
    }
    ESP_LOGI(kTag, "%s: across %d, along %d dots", slug.c_str(), offset.across, offset.along);
    return {200, "{}"};
}

}  // namespace http
