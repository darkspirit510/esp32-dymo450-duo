# Development

How to build, test and release the firmware and web app. The design lives in the [v1 spec](v1-spec.md), and its terms are defined in the [glossary](../GLOSSARY.md).

A web label designer for the DYMO LabelWriter 450 Duo, served by an ESP32-S3 (N16R8). The browser renders labels; the ESP32 drives the printer over USB.

## Layout

```
firmware/            ESP-IDF project: main/ + components/, host tests in each component's host_test/
web/                 Preact app (src/), build tooling (build/), tests, e2e/
scripts/             one bash script per verb
docs/                spec, this file and the manual hardware smoke checklist
.github/workflows/   ci, release (and goldens, run by hand)
```

## Prerequisites

Each script checks only what it needs and fails with a one-line hint.

| Needed for | What |
|---|---|
| `build-web`, `test web` | Node as pinned in [`web/.nvmrc`](../web/.nvmrc) (`nvm install` in `web/`) |
| `build-firmware`, `flash`, `monitor` | <!-- renovate: espressif/idf -->ESP-IDF v6.1.1 installed natively, `. $IDF_PATH/export.sh` run in the shell |
| `test browser`, `test e2e`, `test firmware` | Docker, running (the suites run in pinned containers) |
| `flash`, `monitor` | The board's **UART-bridge** port plugged in; the native USB port is the printer's USB host |
| `deploy` | `curl`, and the device reachable on the LAN |

Scripts are plain bash and need nothing else on macOS or Linux (Windows via WSL).

## Scripts

| Script | Does |
|---|---|
| `scripts/build` | `build-web`, then `build-firmware` |
| `scripts/build-web` | `npm run build` → hashed files in `web/dist/` + the firmware asset table (`assets.cpp`); fails above the flash budget |
| `scripts/build-firmware` | `idf.py build` for `esp32s3`, consuming the asset table (never runs npm), plus the merged `firmware/build/full-flash.bin` |
| `scripts/flash [--erase] [--port P] [--monitor] [--no-build]` | build, then `idf.py flash` over the UART bridge (keeps NVS; `--erase` wipes the chip) |
| `scripts/deploy [--host H] [--no-build]` | build, then upload the firmware over the LAN (`POST /api/ota/upload`, host default `dymo.local`); refuses while the device is busy, waits for the restart and fails unless the device reports the built Version |
| `scripts/release-assets v<count>` | for the `release` workflow: checks the tag against the Version (no `-dirty` build) and collects `firmware.bin`, `dymo450duo-v<count>-full-flash.bin` and `SHA256SUMS` in `firmware/build/release/` |
| `scripts/monitor [--port P]` | `idf.py monitor` with backtrace decoding |
| `scripts/test [web\|browser\|e2e\|firmware\|all]` | test suites, default `all` |
| `scripts/dev [--device H]` | Vite dev server with the fake ESP32 API (script it with `POST /__fake/scenario`; `POST /__fake/ntp-sync` stands in for an NTP sync; `POST /__fake/release` with `{ "latest": "150" }` publishes a release), or proxying `/api/*` to a real device at `H` |
| `scripts/version` | prints the Version, `<count>-g<shorthash>[-dirty]` |
| `scripts/subset-fonts` | maintenance only, needs [uv](https://docs.astral.sh/uv/): regenerates the bundled WOFF2 subsets and `OFL.txt` files from pinned google/fonts sources; the build never runs it |

**Port:** `--port` wins; otherwise the script uses the only `/dev/cu.usbserial*`, `/dev/cu.wchusbserial*` or `/dev/ttyUSB*`, and fails listing the candidates if there are several.

**Version:** `<count>` is `git rev-list --count HEAD`, so clones need full history. The same string is the firmware's `PROJECT_VER` and the web app's build constant; `build-firmware` refuses an asset table built for another Version.

## First install from a clone

With the board's UART port plugged in:

```sh
scripts/flash --erase --monitor
```

Later builds go over the air with `scripts/deploy`. `full-flash.bin` is never an update: the device refuses it.

## Media

The Media catalogue lives in [`web/src/media/catalogue.ts`](../web/src/media/catalogue.ts), in picker order. The app never shows product numbers; they are in the [README](../README.md#-supported-media) and in code comments only. Every paper product number is checked against its `*PageSize` line in DYMO's `lw450dl.ppd`.

To add a paper size, follow *Adding a paper size* in the [spec](v1-spec.md#adding-a-paper-size), and add a row to the README's media table.

## Fonts

Arimo (Arial-metric) and Archivo Narrow, 4 styles each, subset to Latin-1 + ẞ, €, German quotes and dashes: about 84 KB of WOFF2 in [`web/src/fonts/`](../web/src/fonts/). Both are under the SIL Open Font License 1.1, and each family's `OFL.txt` ships with the app under `/licences/`.

## Releases

Every push to main that changes more than docs (`**.md`, `LICENSE`, `docs/images/**`) is a release. Nothing is tagged by hand.

1. For a change that touches the device (printing, USB, Wi-Fi, OTA), run the [manual hardware smoke checklist](hardware-smoke-checklist.md) and tick it off in its PR before merging.
2. On the merge, the `release` workflow runs the `ci` jobs, takes `<count>` from `scripts/version` of the pushed commit, checks tag `v<count>` with `scripts/release-assets`, and publishes the release with `firmware.bin`, `dymo450duo-v<count>-full-flash.bin` and `SHA256SUMS`. `firmware.bin` never carries the version: devices pull it by that name. `gh release create` makes the tag. Releases run one at a time, in push order.
3. Devices see it at their next update check.

## Design notes

### Status is read from one printer at a time

The LabelWriter 450 Duo is two printers in one box: the Label printer and the Tape printer. The ESP32 can only read the status of **one of them at a time**. Asking both in turn (`ESC A` alternating between them) makes the Tape printer's replies stall for about 10 s and lose most answers, while asking just one stays reliable (3569/3569 replies over a 1 h soak).

So the ESP32 checks only the printer that the selected Media needs, as named in the status request (`GET /api/status?printer=tape|label`). The other printer is reported as `not-checked`. When two devices ask for different printers, the ESP32 keeps checking one for at least about 5 s before it switches. The shared print state (`busy` and the current job) doesn't depend on this and is always reported for both.

After both printers were polled, the Tape printer may hold back its next reply until about **10 s after the last `ESC A`** it got. So the ESP32 keeps at most one `ESC A` unanswered and asks again only after the reply, or after 15 s without one. Asking every second restarted the Tape printer's wait each time: it stayed silent for about 100 s, until its input buffer filled, and a tape job meanwhile waited without a word ([#65](https://github.com/darkspirit510/esp32-dymo450-duo/issues/65)). Now a held reply costs about 10 s, and a plain switch from label to tape still answers at once.

This is a v1 compromise, kept for now. Revisit it if two devices regularly work on different printers at the same time.

Source: the resolutions of *Native ESP-IDF driver spike on the real printer* ([#7](https://github.com/darkspirit510/esp32-dymo450-duo/issues/7)) and *Browser to ESP32 API contract* ([#11](https://github.com/darkspirit510/esp32-dymo450-duo/issues/11)).
