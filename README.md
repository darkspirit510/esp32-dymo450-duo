# esp32-dymo450-duo

A web label designer for the DYMO LabelWriter 450 Duo, served by an ESP32-S3 (N16R8). The browser renders labels; the ESP32 drives the printer over USB. See the [v1 spec](docs/v1-spec.md).

## Layout

```
firmware/            ESP-IDF project: main/ + components/, host tests in each component's host_test/
web/                 Preact app (src/), build tooling (build/), tests, e2e/
scripts/             one bash script per verb
docs/                spec and research
.github/workflows/   ci
```

## Prerequisites

Each script checks only what it needs and fails with a one-line hint.

| Needed for | What |
|---|---|
| `build-web`, `test web` | Node as pinned in [`web/.nvmrc`](web/.nvmrc) (`nvm install` in `web/`) |
| `build-firmware`, `flash`, `monitor` | <!-- renovate: espressif/idf -->ESP-IDF v6.1.1 installed natively, `. $IDF_PATH/export.sh` run in the shell |
| `test browser`, `test e2e`, `test firmware` | Docker, running (the suites run in pinned containers) |
| `flash`, `monitor` | The board's **UART-bridge** port plugged in; the native USB port is the printer's USB host |

Scripts are plain bash and need nothing else on macOS or Linux (Windows via WSL).

## Scripts

| Script | Does |
|---|---|
| `scripts/build` | `build-web`, then `build-firmware` |
| `scripts/build-web` | `npm run build` → hashed files in `web/dist/` + the firmware asset table (`assets.cpp`); fails above the flash budget |
| `scripts/build-firmware` | `idf.py build` for `esp32s3`, consuming the asset table (never runs npm) |
| `scripts/flash [--erase] [--port P] [--monitor] [--no-build]` | build, then `idf.py flash` over the UART bridge (keeps NVS; `--erase` wipes the chip) |
| `scripts/monitor [--port P]` | `idf.py monitor` with backtrace decoding |
| `scripts/test [web\|browser\|e2e\|firmware\|all]` | test suites, default `all` |
| `scripts/version` | prints the Version, `<count>-g<shorthash>[-dirty]` |

**Port:** `--port` wins; otherwise the script uses the only `/dev/cu.usbserial*`, `/dev/cu.wchusbserial*` or `/dev/ttyUSB*`, and fails listing the candidates if there are several.

**Version:** `<count>` is `git rev-list --count HEAD`, so clones need full history. The same string is the firmware's `PROJECT_VER` and the web app's build constant; `build-firmware` refuses an asset table built for another Version.

## First install

From a clone, with the board's UART port plugged in:

```sh
scripts/flash --erase --monitor
```

## Design notes

### Status is read from one printer at a time

The LabelWriter 450 Duo is two printers in one box: the Label printer and the Tape printer. The ESP32 can only read the status of **one of them at a time**. Asking both in turn (`ESC A` alternating between them) makes the Tape printer's replies stall for about 10 s and lose most answers, while asking just one stays reliable (3569/3569 replies over a 1 h soak).

So the ESP32 checks only the printer that the selected Media needs, as named in the status request (`GET /api/status?printer=tape|label`). The other printer is reported as `not-checked`. When two devices ask for different printers, the ESP32 keeps checking one for at least about 5 s before it switches. The shared print state (`busy` and the current job) doesn't depend on this and is always reported for both.

This is a v1 compromise, kept for now. Revisit it if two devices regularly work on different printers at the same time.

Source: the resolutions of *Native ESP-IDF driver spike on the real printer* ([#7](https://github.com/darkspirit510/esp32-dymo450-duo/issues/7)) and *Browser to ESP32 API contract* ([#11](https://github.com/darkspirit510/esp32-dymo450-duo/issues/11)).
