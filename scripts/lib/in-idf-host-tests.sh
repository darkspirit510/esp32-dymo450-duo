# Runs inside the espressif/idf container, started by scripts/test firmware.
# Builds every firmware host-test project (a host_test/ directory) for the linux target and runs it.
# managed_components/ is skipped: registry components (mdns) ship host tests of their own.
set -euo pipefail

projects=()
while IFS= read -r project; do
  projects+=("${project}")
done < <(find /repo/firmware -type d \( -name build -o -name managed_components \) -prune -o -type f -path '*/host_test/CMakeLists.txt' -print | sed 's|/CMakeLists.txt$||' | sort)

if [[ ${#projects[@]} -eq 0 ]]; then
  echo "error: no firmware host_test projects found" >&2
  exit 1
fi

for project in "${projects[@]}"; do
  echo "=== ${project#/repo/}"
  idf.py -C "${project}" -B "${project}/build" --preview set-target linux
  idf.py -C "${project}" -B "${project}/build" build
  elf="$(find "${project}/build" -maxdepth 1 -name '*.elf' | head -n 1)"
  "${elf}"
done
