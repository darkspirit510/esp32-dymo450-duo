# Shared helpers, sourced by every script. Plain bash 3.2 (stock macOS): builtins only up here.

REPO_ROOT="$(cd "${BASH_SOURCE[0]%/*}/../.." && pwd)"
# shellcheck source=versions.sh
source "${REPO_ROOT}/scripts/lib/versions.sh"

# Prints one line to stderr and exits.
die() {
  echo "error: $*" >&2
  exit 1
}

require_node() {
  local wanted
  wanted="$(<"${REPO_ROOT}/web/.nvmrc")"
  if ! command -v node >/dev/null 2>&1 || ! command -v npm >/dev/null 2>&1; then
    die "Node not found; install Node ${wanted} (e.g. 'nvm install' in web/)"
  fi
  local actual
  actual="$(node --version)"
  actual="${actual#v}"
  if [[ "${actual%%.*}" != "${wanted%%.*}" ]]; then
    die "Node ${actual} found, but web/.nvmrc wants ${wanted}; run 'nvm use' in web/"
  fi
}

# Runs npm ci in web/ when node_modules is missing or older than the lockfile.
ensure_node_modules() {
  local web="${REPO_ROOT}/web"
  if [[ ! -d "${web}/node_modules" ]] || [[ "${web}/package-lock.json" -nt "${web}/node_modules/.package-lock.json" ]]; then
    (cd "${web}" && npm ci)
  fi
}

require_idf() {
  if [[ -z "${IDF_PATH:-}" ]] || ! command -v idf.py >/dev/null 2>&1; then
    die "ESP-IDF not found; install ESP-IDF ${IDF_VERSION} and run '. \$IDF_PATH/export.sh'"
  fi
  local actual
  actual="$(idf.py --version 2>/dev/null || true)"
  if [[ ! "${actual}" =~ (^|[^0-9.])${IDF_VERSION//./\\.}([^0-9]|$) ]]; then
    die "found '${actual}', but this project needs ESP-IDF ${IDF_VERSION}; export that version's IDF_PATH"
  fi
}

require_docker() {
  if ! command -v docker >/dev/null 2>&1; then
    die "Docker not found; install Docker (Docker Desktop on macOS)"
  fi
  if ! docker info >/dev/null 2>&1; then
    die "Docker is not running; start Docker Desktop or the docker daemon"
  fi
}

require_web_build() {
  if [[ ! -f "${REPO_ROOT}/firmware/components/web_assets/generated/assets.cpp" ]]; then
    die "the web asset table is missing; run scripts/build-web first"
  fi
}

# Prints the serial port to use: the explicit one if given, else the only UART bridge plugged in.
# DYMO_DEV_DIR overrides /dev for tests.
pick_port() {
  local explicit="${1:-}"
  if [[ -n "${explicit}" ]]; then
    echo "${explicit}"
    return 0
  fi
  local dev="${DYMO_DEV_DIR:-/dev}"
  local candidates=()
  local path
  for path in "${dev}"/cu.usbserial* "${dev}"/cu.wchusbserial* "${dev}"/ttyUSB*; do
    if [[ -e "${path}" ]]; then
      candidates+=("${path}")
    fi
  done
  if [[ ${#candidates[@]} -eq 0 ]]; then
    die "no UART-bridge serial port found; plug the board's UART port in (not the native USB port) or pass --port"
  fi
  if [[ ${#candidates[@]} -gt 1 ]]; then
    die "several serial ports found (${candidates[*]}); choose one with --port"
  fi
  echo "${candidates[0]}"
}

# Prints the Version in a firmware image's app descriptor (32 bytes at offset 48), or nothing for a file that is
# no app image (the descriptor's magic word 0xABCD5432 at offset 32 is missing).
image_version() {
  local image="$1"
  local magic
  magic="$(dd if="${image}" bs=1 skip=32 count=4 2>/dev/null | od -An -tx1 | tr -d ' \n')"
  if [[ "${magic}" != 3254cdab ]]; then
    return 0
  fi
  dd if="${image}" bs=1 skip=48 count=32 2>/dev/null | LC_ALL=C tr -d '\000'
}

# Prints the first value of "key" in a flat reading of a JSON reply: a string without its quotes, or a number,
# true, false or null. Enough for the status poll's fields; the top-level ones come before nested ones there.
json_field() {
  local json="$1" key="$2"
  # A missing key prints nothing rather than failing the caller under `set -e`.
  { printf '%s' "${json}" | grep -o -E "\"${key}\":(\"[^\"]*\"|[^,}]*)" || true; } | head -n 1 | sed -E 's/^"[^"]*"://; s/^"//; s/"$//'
}
