#include "http/OtaApi.h"

#include "esp_log.h"
#include "http/ApiNames.h"
#include "http/DesignerApi.h"
#include "http/StatusJson.h"
#include "http/UploadImageStream.h"

namespace http {

namespace {

constexpr const char* kTag = "ota";

ApiResponse failure(ota::OtaError error) {
    return DesignerApi::error(ApiNames::errorOf(error));
}

}  // namespace

OtaApi::OtaApi(
    ota::Updater& updater,
    ota::UpdateCheck& check,
    ota::LastUpdate& lastUpdate,
    ota::FlashTarget& flash,
    Installer& installer
)
    : updater_(updater), check_(check), lastUpdate_(lastUpdate), flash_(flash), installer_(installer) {}

ApiResponse OtaApi::upload(size_t contentLength, BodyReader& body) {
    // esp_ota refuses to begin while the running app awaits its self-test (up to 60 s after an update).
    if (lastUpdate_.pendingVerify() || !updater_.reserve()) {
        return DesignerApi::error(ApiError::Busy);
    }
    ESP_LOGI(kTag, "firmware upload of %u bytes", static_cast<unsigned>(contentLength));
    UploadImageStream stream(body, flash_, contentLength);
    const auto updated = updater_.run(stream);
    if (!updated) {
        ESP_LOGW(kTag, "upload refused: %s", ApiNames::of(ApiNames::errorOf(updated.error())).data());
        return failure(updated.error());
    }
    return {202, "{}"};
}

ApiResponse OtaApi::check() {
    const auto info = check_.checkNow();
    if (!info) {
        return failure(info.error());
    }
    return {200, StatusJson::update(*info)};
}

ApiResponse OtaApi::install() {
    const auto tag = check_.latestTag();
    if (!tag) {
        return DesignerApi::error(ApiError::BadRequest);
    }
    if (lastUpdate_.pendingVerify() || !updater_.reserve()) {
        return DesignerApi::error(ApiError::Busy);
    }
    ESP_LOGI(kTag, "installing release %s", tag->c_str());
    if (!installer_.start(*tag)) {
        updater_.abandon(ota::OtaError::DownloadFailed);
        return failure(ota::OtaError::DownloadFailed);
    }
    return {202, "{}"};
}

ApiResponse OtaApi::ack() {
    lastUpdate_.ack();
    return {200, "{}"};
}

ota::UpdateInfo OtaApi::update() const {
    return check_.info();
}

ota::OtaProgress OtaApi::progress() const {
    return updater_.progress();
}

std::optional<ota::LastUpdateReport> OtaApi::lastUpdate() const {
    return lastUpdate_.report();
}

}  // namespace http
