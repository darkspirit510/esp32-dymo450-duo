# esp32-dymo450-duo

A web label designer for the DYMO LabelWriter 450 Duo, served by an ESP32-S3 (N16R8). The browser renders labels; the ESP32 drives the printer over USB. See the [v1 spec](docs/v1-spec.md).

## Layout

```
firmware/            ESP-IDF project: main/ + components/, host tests in each component's host_test/
web/                 Preact app (src/), build tooling (build/), tests, e2e/
scripts/             one bash script per verb
docs/                spec, research and the manual hardware smoke checklist
.github/workflows/   ci, release (and goldens, run by hand)
```

## Prerequisites

Each script checks only what it needs and fails with a one-line hint.

| Needed for | What |
|---|---|
| `build-web`, `test web` | Node as pinned in [`web/.nvmrc`](web/.nvmrc) (`nvm install` in `web/`) |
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
| `scripts/release-assets v<count>` | for the `release` workflow: checks the tag against the Version (no `-dirty` build) and collects `firmware.bin`, `full-flash.bin` and `SHA256SUMS` in `firmware/build/release/` |
| `scripts/monitor [--port P]` | `idf.py monitor` with backtrace decoding |
| `scripts/test [web\|browser\|e2e\|firmware\|all]` | test suites, default `all` |
| `scripts/dev [--device H]` | Vite dev server with the fake ESP32 API (script it with `POST /__fake/scenario`; `POST /__fake/ntp-sync` stands in for an NTP sync; `POST /__fake/release` with `{ "latest": "150" }` publishes a release), or proxying `/api/*` to a real device at `H` |
| `scripts/version` | prints the Version, `<count>-g<shorthash>[-dirty]` |
| `scripts/subset-fonts` | maintenance only, needs [uv](https://docs.astral.sh/uv/): regenerates the bundled WOFF2 subsets and `OFL.txt` files from pinned google/fonts sources; the build never runs it |

**Port:** `--port` wins; otherwise the script uses the only `/dev/cu.usbserial*`, `/dev/cu.wchusbserial*` or `/dev/ttyUSB*`, and fails listing the candidates if there are several.

**Version:** `<count>` is `git rev-list --count HEAD`, so clones need full history. The same string is the firmware's `PROJECT_VER` and the web app's build constant; `build-firmware` refuses an asset table built for another Version.

## Media

The Media catalogue ([`web/src/media/catalogue.ts`](web/src/media/catalogue.ts)) in picker order. The app never shows product numbers; they are here and in code comments only.

| ID | Name (en / de) | Size | Product numbers |
|---|---|---|---|
| `tape-6` | 6 mm tape / 6-mm-Band | 6 mm | D1 436xx, e.g. 43613 (black on white) |
| `tape-9` | 9 mm tape / 9-mm-Band | 9 mm | D1 409xx, e.g. 40913 (black on white) |
| `tape-12` | 12 mm tape / 12-mm-Band | 12 mm | D1 45010–45021 (one per colour) |
| `tape-19` | 19 mm tape / 19-mm-Band | 19 mm | D1 458xx, e.g. 45803 (black on white) |
| `tape-24` | 24 mm tape / 24-mm-Band | 24 mm | D1 537xx, e.g. 53713 (black on white) |
| `paper-28x89` | Address / Adresse | 28 × 89 mm | 99010 |
| `paper-36x89` | Large address / Adresse (groß) | 36 × 89 mm | 99012 (EU S0722400) |
| `paper-25x54` | Return address / Absender | 25 × 54 mm | 11352 (EU S0722520) |
| `paper-54x101` | Shipping / Versand | 54 × 101 mm | 99014 |
| `paper-59x102` | Large shipping / Versand (groß) | 59 × 102 mm | 30256 |
| `paper-59x190` | Lever arch / Bestätigung | 59 × 190 mm | 99019 |
| `paper-51x89` | Appointment card / Bestell-/Visitenkarte | 51 × 89 mm | 30374 (EU S0929100), non-adhesive |

Every paper product number is checked against its `*PageSize` line in DYMO's `lw450dl.ppd`. Any colour of a tape width works; the Tape type picker sets the colours.

To add a paper size, follow *Adding a paper size* in the [spec](docs/v1-spec.md#adding-a-paper-size).

## Fonts

Arimo (Arial-metric) and Archivo Narrow, 4 styles each, subset to Latin-1 + ẞ, €, German quotes and dashes: about 84 KB of WOFF2 in [`web/src/fonts/`](web/src/fonts/). Both are under the SIL Open Font License 1.1, and each family's `OFL.txt` ships with the app under `/licences/`.

## First install

Either from a clone, with the board's UART port plugged in:

```sh
scripts/flash --erase --monitor
```

or with only a release's `full-flash.bin` (bootloader, partition table and app in one image):

```sh
esptool.py --chip esp32s3 write_flash 0x0 full-flash.bin
```

The device then opens its Setup Wi-Fi network. Later versions arrive over the air: Settings → Updates installs the latest GitHub release or takes an uploaded `firmware.bin`, and `scripts/deploy` uploads a local build. `full-flash.bin` is never an update: the device refuses it.

## Releases

1. Run the [manual hardware smoke checklist](docs/hardware-smoke-checklist.md) and tick it off in the release PR.
2. Tag the merged commit `v<count>`, with `<count>` from `scripts/version` there, and push the tag.
3. The `release` workflow runs the `ci` jobs, checks the tag with `scripts/release-assets`, and publishes the release with `firmware.bin`, `full-flash.bin` and `SHA256SUMS`. Devices see it at their next update check.

## Design notes

### Status is read from one printer at a time

The LabelWriter 450 Duo is two printers in one box: the Label printer and the Tape printer. The ESP32 can only read the status of **one of them at a time**. Asking both in turn (`ESC A` alternating between them) makes the Tape printer's replies stall for about 10 s and lose most answers, while asking just one stays reliable (3569/3569 replies over a 1 h soak).

So the ESP32 checks only the printer that the selected Media needs, as named in the status request (`GET /api/status?printer=tape|label`). The other printer is reported as `not-checked`. When two devices ask for different printers, the ESP32 keeps checking one for at least about 5 s before it switches. The shared print state (`busy` and the current job) doesn't depend on this and is always reported for both.

After both printers were polled, the Tape printer may hold back its next reply until about **10 s after the last `ESC A`** it got. So the ESP32 keeps at most one `ESC A` unanswered and asks again only after the reply, or after 15 s without one. Asking every second restarted the Tape printer's wait each time: it stayed silent for about 100 s, until its input buffer filled, and a tape job meanwhile waited without a word ([#65](https://github.com/darkspirit510/esp32-dymo450-duo/issues/65)). Now a held reply costs about 10 s, and a plain switch from label to tape still answers at once.

This is a v1 compromise, kept for now. Revisit it if two devices regularly work on different printers at the same time.

Source: the resolutions of *Native ESP-IDF driver spike on the real printer* ([#7](https://github.com/darkspirit510/esp32-dymo450-duo/issues/7)) and *Browser to ESP32 API contract* ([#11](https://github.com/darkspirit510/esp32-dymo450-duo/issues/11)).
