#include "ota/ImageRules.h"

namespace ota {

bool ImageRules::accepts(const AppImage& image) const {
    return image.projectName == projectName && image.chipId == chipId;
}

}  // namespace ota
