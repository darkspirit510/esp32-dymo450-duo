# Manual hardware smoke checklist

Every merge to main that ships code is released at once, so run this on the real ESP32-S3 and the LabelWriter 450 Duo before merging a change that touches the device (printing, USB, Wi-Fi, OTA), and tick it off in its PR ([spec §19, Hardware](v1-spec.md#hardware)). There is no hardware-in-the-loop CI, so this list is the only end-to-end check.

Use dummy text only (`Test Test Test`, `Example 123`). Never print a real name or address for a golden or a screenshot.

## Setup

- Flash the build under test: `scripts/flash --monitor` over the UART-bridge port. The native USB port goes to the 450 Duo.
- The device has joined Wi-Fi (Setup mode, `DYMO-Setup-XXXX`, if it hasn't), and the Workbench opens at `http://<hostname>.local`.
- Loaded: a 12 mm D1 cassette in the tape printer, 28 × 89 mm address labels in the label printer.
- Keep `scripts/monitor` open: the `job` and `api` log lines show each job's state.

Copy this block into the PR and tick it:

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
3. Expect: one label feeds to the tear bar, the text is upright and not mirrored, nothing is clipped; success shows only after the settle window (about 2 s).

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

Once per board: flash a build with rollback in the bootloader (`scripts/flash`, after deleting `firmware/sdkconfig` so the new defaults apply). OTA never replaces the bootloader.

1. Settings → Updates → Upload firmware file with a newer local `firmware.bin` (`firmware/build/dymo450duo.bin`). Expect the "Updating, don't power off" overlay with the upload percentage, "Restarting…", then "Updated to <n>"; OK clears it, and About shows the new Version.
2. Upload the same file again: a confirmation ("is already running") comes first.
3. Upload `firmware/build/full-flash.bin`: "This file is not firmware for this device", no restart, the Version unchanged.
4. `scripts/deploy --no-build` with a fresh build: it ends with "dymo.local runs <Version>".
5. With a published release newer than the device: the dot on the gear and on Updates, Install pulls it with the download percentage and restarts into it. Without one: Check now says "None published".
6. Rollback: upload a newer build and pull power within a few seconds of the restart, before the self-test passes. Expect the previous Version back and "Update to <n> failed and was rolled back to <m>".

### Clock and Diagnostics

1. Settings → Device: Time reads "Synced via NTP (…)" within a minute of joining. With the NTP server field empty, the server is the router's (DHCP option 42) if it sends one, else `pool.ntp.org`.
2. Enter a reachable NTP server (e.g. the router's IP) and Apply: no reboot, Time shows that server after the next sync. Enter `not a server`: "Not a valid NTP server". Clear it again.
3. Settings → Diagnostics: the reset reason matches how the board started (power cycle → Power on, `esp_restart` → Software restart), the Device log shows the boot lines with real times, and `scripts/monitor` still prints every line.
4. Turn on Verbose logging: Debug lines appear; reboot: Verbose is off again.
5. Join Setup mode once (Forget Wi-Fi) and set up Wi-Fi again: neither `scripts/monitor` nor Download log contains the Wi-Fi password.
6. Download last print job is disabled while a job prints; afterwards it saves `job-<id>-<media>.bin`.

### Printer calibration

Two prints per Media at most: one Test pattern, one after the correction.

1. Settings → Printer calibration lists every Media at 0.0 mm. Select 12 mm tape and Print test pattern. Expect: a 6 cm tape with "F↑ +" upright at the leading end, the arrow pointing to the tape edge the scale counts "+" towards, and the centre line along the middle.
2. Fold the tape in half lengthwise and read the scale at the fold. Enter it as the correction and Apply; print the Test pattern again. Expect: the centre line now on the fold (within one tick).
3. Deliberate offset: Apply +1.0 and print again. Expect: the whole print moved about 1 mm towards the "+" edge. Reset to 0.
4. Same on paper (Appointment cards): fold crosswise too for the along scale; Apply +1.0 along. Expect: the print about 1 mm further from the leading edge. Reset to 0.
5. While a job runs the section is greyed out; offsets survive a reboot and Forget Wi-Fi.

### Last-job bytes match the approved goldens

With every Calibration offset at 0 (`curl http://<hostname>.local/api/calibration` answers `{}`): `last.bin` carries the offsets.

Send the committed golden rows, not a Workbench print: each browser antialiases text a little differently, so only the pinned container reproduces the golden rows exactly (see *Approval goldens* below). From the repo root, with `F=firmware/components/http/host_test/fixtures`:

1. Print the tape golden and compare its bytes. Expect: one `Test Test Test` tape, and no output from `cmp` (identical).
   ```sh
   curl -X POST --data-binary @$F/golden-tape-12.bin -H 'Content-Type: application/octet-stream' "http://<hostname>.local/api/print?$(cat $F/golden-tape-12.query)"
   curl -o last.bin http://<hostname>.local/api/print/last.bin && cmp last.bin $F/approved-tape-12.bin
   ```
2. Same for the label golden (`golden-paper-51x89`, Appointment cards loaded) against `approved-paper-51x89.bin`.
3. While a job runs, `last.bin` answers `409 busy`; right after a reboot it answers `404 no-job`.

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
4. Done in #43: the total was right (66 mm sent, 66 mm printed), but the content came out 7.1 mm further along (16.5 / 2.5 mm blanks for 9.3 / 9.5 mm sent). `DymoEncoder::kTapeLeadShiftRows` (50 rows) moves it back, and 7.9 mm padding makes each blank the 10.6 mm leader: 69 mm printed, 11 mm each end.

### Approval goldens

`last.bin` holds only the encoded DYMO stream, so each golden needs the rows that produced it as well. `web/src/print/contractFixture.browser.test.ts` writes them for each golden Design (`golden-<media>.bin` / `.query` in `firmware/components/http/host_test/fixtures/`), and `test_approval_goldens.cpp` feeds them through the parser and the encoder and fails on any byte difference from `approved-<media>.bin`. A change to the renderer, the fonts or the encoder then fails until someone re-prints, checks and re-approves the bytes.

The golden Designs, both the New Design defaults and 1 copy: `Test Test Test` on 12 mm tape, and `Test Test Test` / `Example 123` on Appointment cards (51 × 89 mm).

The rows must come from the pinned container, not a desktop browser: in #43 a desktop Chrome rendered the tape golden with 4097 black dots where the container renders 3651, so its `last.bin` could never match. To (re-)approve:

1. Regenerate the rows: the `goldens` workflow (or `UPDATE_GOLDENS=1 scripts/test browser`, the same container).
2. Print each golden's rows with the `curl -X POST` line from *Last-job bytes match the approved goldens* and check the print by eye: upright, centred, nothing clipped.
3. Save each `last.bin` as `approved-<media>.bin` and commit it with the rows.
