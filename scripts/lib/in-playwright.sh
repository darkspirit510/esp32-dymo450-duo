# Runs inside the Playwright container, started by scripts/test. Argument: the npm script to run.
set -euo pipefail

cd /repo/web
if [[ ! -f node_modules/.package-lock.json ]] || ! cmp -s package-lock.json node_modules/.lock-copy; then
  npm ci --prefer-offline --no-audit --no-fund
  cp package-lock.json node_modules/.lock-copy
fi
npm run "$1"
