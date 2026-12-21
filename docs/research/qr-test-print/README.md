# QR test print kit

For *Test-print QR sizes on the real printer* (#99), part of *Map: Element designer with Templates* (#89).
Throwaway branch, never merged.

Each `.bin` is a raw `POST /api/print` body. It is built by `make.mjs` with `uqr` at ECC M, in the same raster
orientation as `web/src/raster/rasterize.ts`, so it is what the future Barcode Element would print. Every
code links to `https://example.com/qr-test/…` and ends in `-d<dots per module>` (or `-u53` for the uneven one), so a scan tells which code was read.
All codes decode in software (`zbarimg` on the generated previews); the real print is what's being tested.

| File | Media | Codes, left to right along the Media |
|---|---|---|
| `paper-54x101` | 54 × 101 mm label | 100 chars, version 6 (41 modules), at **6, 4, 3, 2** dots per module (20.8 / 13.9 / 10.4 / 6.9 mm); then one column with a 45-char link, version 4: on top an **uneven ~5.3** dots per module (fixed 14.8 mm, module edges rounded to whole dots, so modules are 5 or 6 dots wide, ends in `-u53`), below it the same link at an even **5** (14.0 mm, `-d5`) to compare |
| `paper-59x190` | 59 × 190 mm (99019) label | the same six codes as `paper-54x101`, spaced further apart; printed instead of it when the 54 × 101 labels ran out |
| `tape-12` | 12 mm tape, black on white | 40 chars, version 3, at **2** dots (8.2 mm); then `HTTPS://EXAMPLE.COM`, version 1, at **3** dots (8.9 mm). 3 dots fits only version 1 in the 64-dot band. |
| `tape-24` (optional) | 24 mm tape, black on white | 100 chars, version 6, at **2** and **3** dots (11.6 / 17.4 mm) |

## Print

```
docs/research/qr-test-print/send paper-54x101   # label loaded in the Label printer
docs/research/qr-test-print/send tape-12        # 12 mm cassette in the Tape printer
docs/research/qr-test-print/send tape-24        # optional
```

One copy each, so within the print budget. Add a host as the second argument if the board isn't `dymo.local`.
To rebuild the bodies: `npm install uqr@0.1.2` next to `make.mjs`, then `node make.mjs`.

## Scan and record

Scan each code with the iPhone camera and an Android camera app from about 10–20 cm. For each code note:
reads at once, reads slowly or only up close (and at what distance), or doesn't read. On 12 mm tape, also check
that the code is centred across the tape, with blank tape above and below it (the quiet zone falls on the margin).
