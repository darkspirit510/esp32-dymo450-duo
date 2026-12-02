# Pinned toolchain versions, read by the scripts. Renovate updates these lines.
# The ESP-IDF version must match the CI container in .github/workflows/ci.yml and docs/development.md.

IDF_VERSION="v6.1.1"
IDF_IMAGE="espressif/idf:${IDF_VERSION}"

# Must match @playwright/test in web/package.json (a web test checks this).
PLAYWRIGHT_IMAGE="mcr.microsoft.com/playwright:v1.65.1-noble"
