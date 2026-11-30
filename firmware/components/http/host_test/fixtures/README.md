# Contract fixture

What the browser sends to `POST /api/print` for one known Design ("Test" on 12 mm tape, the New Design defaults, 2 copies, Tape type 0):

- `contract-tape-12.query`: the query string, no `?` and no trailing newline.
- `contract-tape-12.bin`: the body, `bytesPerRow × rows` packed 1-bit rows. Row 0 is fed first, bit 7 is the leftmost dot, 1 = black.

Written by `web/src/print/contractFixture.browser.test.ts`. Do not edit by hand. The browser suite fails when they are stale; regenerate them (with the PBM goldens) by running the `goldens` workflow on your branch.

# Approval goldens

- `golden-<media>.query` / `.bin`: what the browser sends for each golden Design, 1 copy (`tape-12`: `Test Test Test`; `paper-51x89`: `Test Test Test` / `Example 123`), written by the same browser test from the pinned container.
- `approved-<media>.bin`: `GET /api/print/last.bin` after printing those rows on the real 450 Duo and checking the print by eye.

`test_approval_goldens.cpp` fails on any byte difference. Re-approve as in the [smoke checklist](../../../../../docs/hardware-smoke-checklist.md#approval-goldens).
