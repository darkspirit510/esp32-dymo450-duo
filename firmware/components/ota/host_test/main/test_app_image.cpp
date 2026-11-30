#include <vector>

#include "ImageBytes.h"
#include "ota/AppImage.h"
#include "ota/ImageRules.h"
#include "unity.h"

using ota::AppImage;
using ota::ImageRules;

namespace {

const ImageRules kRules{"dymo450duo", ImageBytes::kEsp32s3};

}  // namespace

void test_the_start_of_an_app_image_gives_its_project_version_and_chip() {
    const auto image = AppImage::read(ImageBytes::app("dymo450duo", "150-gdef5678"));

    TEST_ASSERT_TRUE(image.has_value());
    TEST_ASSERT_EQUAL_STRING("dymo450duo", image->projectName.c_str());
    TEST_ASSERT_EQUAL_STRING("150-gdef5678", image->version.c_str());
    TEST_ASSERT_EQUAL_UINT16(ImageBytes::kEsp32s3, image->chipId);
}

void test_the_start_of_full_flash_bin_is_no_app_image() {
    TEST_ASSERT_FALSE(AppImage::read(ImageBytes::bootloader()).has_value());
}

void test_too_few_bytes_or_another_magic_byte_are_no_app_image() {
    auto bytes = ImageBytes::app("dymo450duo", "150-gdef5678");
    TEST_ASSERT_FALSE(AppImage::read(std::vector<uint8_t>(bytes.begin(), bytes.end() - 1)).has_value());

    bytes[0] = 0x7F;
    TEST_ASSERT_FALSE(AppImage::read(bytes).has_value());
}

void test_a_version_filling_all_32_bytes_is_read_without_running_past_them() {
    auto bytes = ImageBytes::app("dymo450duo", "");
    for (size_t i = 0; i < 32; i++) {
        bytes[32 + 16 + i] = '9';
    }

    TEST_ASSERT_EQUAL_size_t(32, AppImage::read(bytes)->version.size());
}

void test_the_rules_accept_this_project_on_this_chip_only() {
    TEST_ASSERT_TRUE(kRules.accepts(*AppImage::read(ImageBytes::app("dymo450duo", "150-gdef5678"))));
    TEST_ASSERT_FALSE(kRules.accepts(*AppImage::read(ImageBytes::app("other_project", "150-gdef5678"))));
    TEST_ASSERT_FALSE(kRules.accepts(*AppImage::read(ImageBytes::app("dymo450duo", "150-gdef5678", 5))));
}

void runAppImageTests() {
    RUN_TEST(test_the_start_of_an_app_image_gives_its_project_version_and_chip);
    RUN_TEST(test_the_start_of_full_flash_bin_is_no_app_image);
    RUN_TEST(test_too_few_bytes_or_another_magic_byte_are_no_app_image);
    RUN_TEST(test_a_version_filling_all_32_bytes_is_read_without_running_past_them);
    RUN_TEST(test_the_rules_accept_this_project_on_this_chip_only);
}
