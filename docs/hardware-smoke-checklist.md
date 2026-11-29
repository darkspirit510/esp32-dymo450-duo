# Manual hardware smoke checklist

Run this on the real ESP32-S3 and the LabelWriter 450 Duo before every `v*` tag, and tick it off in the release PR ([spec §19, Hardware](v1-spec.md#hardware)). There is no hardware-in-the-loop CI, so this list is the only end-to-end check.

Use dummy text only (`Test Test Test`, `Example 123`). Never print a real name or address for a golden or a screenshot.

## Setup

- Flash the build under test: `scripts/flash --monitor` over the UART-bridge port. The native USB port goes to the 450 Duo.
- The device has joined Wi-Fi (Setup mode, `DYMO-Setup-XXXX`, if it hasn't), and the Workbench opens at `http://<hostname>.local`.
- Loaded: a 12 mm D1 cassette in the tape printer, 28 × 89 mm address labels in the label printer.
- Keep `scripts/monitor` open: the `job` and `api` log lines show each job's state.

Copy this block into the release PR and tick it:

```markdown
- [ ] Tape print
- [ ] Label print
- [ ] Copies
- [ ] No-cassette wait, then insert
- [ ] Paper-out
- [ ] Unplug
- [ ] OTA
- [ ] Clock and Diagnostics
- [ ] Last-job bytes match the approved goldens
```

## Checks

### Tape print

1. Select **12 mm tape**, type `Test Test Test`, keep Fit and Auto length.
2. Print one copy.
3. Expect: the tape prints and is cut; the text reads the right way round, is centred across the tape, and matches the preview; the Print button shows ✓ "Printed".

### Label print

1. Select **Address (28 × 89 mm)**, type two lines of dummy text, Centre / Middle.
2. Print one copy.
3. Expect: one label feeds to the tear bar, the text is upright and not mirrored, nothing is clipped; success shows only after the settle window (about 3 s).

### Copies

1. Tape and then label, 3 copies each.
2. Expect: "Printing 1 of 3" … "3 of 3", three cut tapes and three labels. Press Cancel during a 5-copy job: it stops after the copy in flight and the grey banner says "Cancelled: n of 5 printed".

### No-cassette wait, then insert

1. Take the tape cassette out. The printer status shows no cassette within about 1 s.
2. Press Print. Expect: the waiting dialog ("Please insert tape …") with Cancel, and `waiting-for-media` on every open device.
3. Insert the cassette. Expect: the job starts by itself and prints once.
4. Repeat, but press Cancel instead of inserting. Expect: nothing prints, the job ends `cancelled`.

### Paper-out

1. Take the labels out of the label printer (it still reads ready while idle).
2. Print one label. Expect: after the settle window, the red banner "1 of 1 labels not printed" with Retry; `failed` / `paper-out`.
3. Reload the labels, press Retry. Expect: one label prints and the status returns to ready.

### Unplug

1. Pull the 450 Duo's USB cable (or switch it off) while idle. Expect: "Printer disconnected" and Print greyed out within about 1 s.
2. Plug it back in. Expect: ready again with no reboot of the ESP32.
3. Pull it during a 5-copy job. Expect: `failed` / `printer-disconnected`, and the device keeps serving.

### OTA

Not built yet (OTA slice). Until then, mark it "n/a: OTA not in this build" in the release PR. Once it ships: upload the next `firmware.bin` from Updates, expect the overlay through the reboot and "Updated to <n>"; then upload the release `full-flash.bin` and expect `ota-wrong-image` with the running app untouched.

### Clock and Diagnostics

1. Settings → Device: Time reads "Synced via NTP (…)" within a minute of joining. With the NTP server field empty, the server is the router's (DHCP option 42) if it sends one, else `pool.ntp.org`.
2. Enter a reachable NTP server (e.g. the router's IP) and Apply: no reboot, Time shows that server after the next sync. Enter `not a server`: "Not a valid NTP server". Clear it again.
3. Settings → Diagnostics: the reset reason matches how the board started (power cycle → Power on, `esp_restart` → Software restart), the Device log shows the boot lines with real times, and `scripts/monitor` still prints every line.
4. Turn on Verbose logging: Debug lines appear; reboot: Verbose is off again.
5. Join Setup mode once (Forget Wi-Fi) and set up Wi-Fi again: neither `scripts/monitor` nor Download log contains the Wi-Fi password.
6. Download last print job is disabled while a job prints; afterwards it saves `job-<id>-<media>.bin`.

### Last-job bytes match the approved goldens

1. Print the golden tape Design (below) once. Then download the bytes:
   `curl -OJ http://<hostname>.local/api/print/last.bin`
2. Compare with the committed golden: `cmp job-*-tape-12.bin <golden>`. Expect: no output (identical).
3. Same for the golden label Design and its golden.
4. While a job runs, `last.bin` answers `409 busy`; right after a reboot it answers `404 no-job`.

Until the goldens exist (see below), mark this "n/a: no approved goldens yet".

## First hardware slice: goldens and placeholders

Done once, by the first hardware slice (#43). Each step updates a constant and the spec's [placeholder table](v1-spec.md#placeholders-confirmed-by-the-first-hardware-slice).

### Label bit order and mirror direction

1. Print a label with an asymmetric marker: `F` alone in the top-left corner (Left / Top), on Address labels.
2. Read the printed label the way it comes out of the tear bar. If the `F` is mirrored or in the wrong corner, change `DymoEncoder::kLabelRowOrder` (`firmware/components/printer/include/printer/DymoEncoder.h`) to `RowOrder::Mirrored`, reflash and print again.
3. Do the same on 12 mm tape (Left alignment) for `kTapeRowOrder`.
4. Once the Test pattern exists (calibration slice), its "F↑ +" marker repeats this check per Media.

### Label settle window

1. Take the paper out. With `scripts/monitor` open, print one label and note the time of the `job … : 1 copies of paper-…` line.
2. Note when the status turns paper-out (`ESC A` `a1` / port status `38`): watch `GET /api/status?printer=label` once a second, or add a temporary log line in the status poller.
3. Set `JobRunner::kLabelSettleMs` to that delay plus at least 1 s headroom, and the "3 s" in spec §8 (Label: paper-out).

### Tape end padding

1. Print `Test Test Test` on 12 mm tape, Fit, Auto length. DYMO Label v8 printed the same text as 6.87 cm.
2. Measure the cut tape end to end, and the blank before the first and after the last dot.
3. Compare the blanks with the printer's own leader (NormalLeader 75 / MinLeader 61 lines at 180 dpi ≈ 10.6 / 8.6 mm). Set `TAPE_END_PADDING_MM` (`web/src/design/FitModel.ts`) so the total matches, then re-run `UPDATE_GOLDENS=1 scripts/test browser` through the `goldens` workflow for the PBM goldens it changes.

### Approval goldens

`last.bin` holds only the encoded DYMO stream, so each golden needs the rows that produced it as well. Those come from the browser, as with the contract fixture (`firmware/components/http/host_test/fixtures/`, written by `web/src/print/contractFixture.browser.test.ts`).

1. With the constants above settled, print the golden tape Design: 12 mm tape, `Test Test Test`, the New Design defaults, 1 copy. Check it prints correctly.
2. `curl -OJ http://<hostname>.local/api/print/last.bin` and commit it as `approved-tape-12.bin` in `firmware/components/http/host_test/fixtures/`.
3. Same for the golden label Design: Address labels, two lines of dummy text, 1 copy, as `approved-paper-28x89.bin`.
4. Extend the contract fixture browser test to also write each golden Design's rows and query string (`golden-tape-12.bin` / `.query`, and the same for the label).
5. Add a firmware test, next to `test_contract_fixture.cpp`, that feeds each golden's query and rows through the parser and the encoder and fails on any byte difference from the approved `.bin`. A change to the renderer, the fonts or the encoder then fails until someone re-prints, checks and re-approves the bytes.
