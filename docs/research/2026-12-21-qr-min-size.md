# Smallest scannable QR on the 450 Duo

Date: 2026-12-21
Question: How small can a QR code print on the LabelWriter 450 Duo and still scan reliably with a phone camera? Which version and error-correction level does a link the user pastes (40–100 characters) need, what fits on half a 54 × 101 mm label and on 12 mm and 24 mm tape, and what defaults and lower limits should the Barcode Element and its fit warnings use? (#91, part of #89)

> **Status: unverified.** Everything below comes from standards, vendor guidance and arithmetic. No QR code has yet been printed on the 450 Duo and scanned. The numbers marked *[Default]* are starting points for the spec. The first real print on each printer must confirm or change them (see [§7](#7-what-a-real-print-must-check)).

## TL;DR

- **Error correction: default M** (15 % recovery). Denso Wave, the inventor of QR, calls M the level "most frequently selected" and suggests it as the default ([Denso error correction][DWECC]). L only gains one version, and only for some link lengths. Q costs one or two versions, which tape cannot spare.
- **Whole dots per module, square.** Label printer (300 dpi): **default 4 dots = 0.34 mm**, the minimum Denso Wave recommends for stable reading ([Denso module size][DWCELL]). Tape printer (180 dpi): **default 3 dots = 0.42 mm**. Sato recommends "more than 2 dots" for 8 and 12 dots/mm heads ([Sato CL4NX manual][SATO]).
- **Lower limits:** never 1 dot/module. **Warn below 4 dots on the Label printer and below 3 dots on the Tape printer; refuse below 2 dots on both** *[Default]*. 2 dots is below the vendor guidance, but it is the only way a link fits on 12 mm tape.
- **Quiet zone: 4 modules on every side, never shrunk by default.** ISO/IEC 18004, Denso Wave, GS1 and Keyence all require it ([Denso code area][DWCODE]; [GS1 UK][GS1UK]; [Keyence][KEY]). It only has to be blank, so it **may lie outside the printable band**, on the blank label edge or the unprinted tape margin. No other Element may intrude into it.
- **What fits:** the half label holds any 40–100 character link at M with room to spare (4 dots: 13.9–16.6 mm). **24 mm tape** holds 100 characters at M with 3 dots (17.4 mm symbol). **12 mm tape** holds only a link of up to **42 characters at M** (53 at L), with 2 dots/module, an 8.2 mm symbol and the quiet zone across in the tape margin. Longer links do not fit 12 mm tape at all at ≥ 2 dots.

---

## 1. The media, from the catalogue

From the PPD geometry in [`web/src/media/catalogue.ts`](../../web/src/media/catalogue.ts) and the dot rule in [`docs/v1-spec.md`](../v1-spec.md) §4 (300 dpi Label printer, 180 dpi Tape printer). Points ÷ 72 × dpi = dots.

| Media | Printable band across | Blank media outside the band, each side (approx.) |
|---|---|---|
| 12 mm tape (`tape-12`) | 25.6 pt = **64 dots = 9.03 mm** | (12 − 9.03) / 2 ≈ 1.5 mm ≈ 10 dots |
| 19 mm tape (`tape-19`) | 40.0 pt = 100 dots = 14.1 mm | ≈ 2.4 mm ≈ 17 dots |
| 24 mm tape (`tape-24`) | 51.2 pt = **128 dots = 18.06 mm** | ≈ 3.0 mm ≈ 21 dots |
| 54 × 101 mm label (`paper-54x101`) | 145.92 pt = **608 dots = 51.5 mm** across; 266.16 pt = 1109 dots = 93.9 mm along | 4.32 pt = 1.5 mm = 18 dots |
| one half of it | **608 × 554 dots = 51.5 × 46.9 mm** | |

Along the tape, length is free (Auto length), so only the height across the tape limits a QR code on tape.

The DYMO technical reference confirms the two heads: the Label printer's 672 elements are ".085 mm square and are spaced at 300 per inch". The tape mechanism uses "a 128-dot, 180-dpi print head" ([LW 450 Tech Ref, "About" and "The Print Head"][LW450]). One dot is therefore 0.0847 mm on labels and 0.1411 mm on tape.

## 2. What the standards and vendors say

### Structure and error correction (ISO/IEC 18004)

- The current edition is **ISO/IEC 18004:2024** ([ISO][ISO]). Its §5.1 (free preview) gives QR symbol sizes of "21 × 21 modules to 177 × 177 modules (versions 1 to 40, increasing in steps of four modules per side)". So a version-V symbol is **17 + 4V modules** wide, **not counting the quiet zone** ([ISO preview][ISOPRV]; also [Denso versions][DWVER]).
- Error correction allows "symbol codeword recovery of L: 7 %, M: 15 %, Q: 25 %, H: 30 %" ([ISO preview §5.1 f][ISOPRV]).
- §5.2: symbols "are intended to be read when marked so that the image is either dark on light or light on dark" (reflectance reversal) ([ISO preview][ISOPRV]). This matters for white-on-black tape (§6).
- The quiet zone clause is §5.3.8 (listed in the preview's contents; its text is not in the preview). The 4-module width below comes from Denso Wave, GS1 and Keyence, which all state it.

### Quiet zone

- Denso Wave: "QR Code requires a four-module wide margin at all sides of a symbol" ([Denso code area][DWCODE]).
- GS1 UK: "the 4-module width Quiet Zone (blank space) which is required around the outside of the QR code" ([GS1 UK][GS1UK]).
- Keyence: "The size of the quiet zones required in a QR code is four modules wide" (two for Micro QR) ([Keyence][KEY]).

### Module size and printers

- Denso Wave: "DENSO WAVE recommends for stable operations that each module is made up of 4 or more dots". Its table gives a 300 dpi thermal head 0.33 / 0.42 / 0.5 mm at 4 / 5 / 6 dots. It also says "The larger the module is, the more stable and easier to read" and recommends printing "as large as possible within the available printing area" ([Denso module size][DWCELL]).
- Sato (thermal label printer maker), on the QR cell size setting: "Recommended to specify more than 2 dots for 8 dots/mm and 12 dots/mm print head" (4 for 24 dots/mm), because smaller cells may not be read ([Sato CL4NX manual][SATO]). The Tape printer's 180 dpi is 7.1 dots/mm and the Label printer's 300 dpi is 11.8 dots/mm, so both fall in that class.
- GS1 sets a retail point-of-sale X-dimension of **0.396–0.990 mm** for QR codes ([GS1 UK][GS1UK], citing GS1 General Specifications §5.12.3.1). This applies to till scanners at a distance, not to a phone held close to a label, so it is an upper reference, not a floor for this project.
- Google ML Kit (the phone-side decoder used by many Android apps): "the smallest meaningful unit of the barcode should be at least 2 pixels wide, and for 2-dimensional codes, 2 pixels tall" ([ML Kit barcode scanning][MLKIT]). A phone camera close to a label resolves many pixels per 0.3 mm module, so **the print, not the camera, sets the limit**. This is an inference and still needs checking on a real print.

### Thermal effects on the 450

- Density depends on heat. The head measures voltage and temperature and adjusts the strobe time ([LW450, "The Print Head"][LW450]). `ESC c/d/e/g` set the strobe to 75 / 87.5 / 100 / 112.5 % ([LW450, p. 19][LW450]).
- The head elements are 0.085 mm square at a 0.0847 mm pitch, so adjacent black dots touch, and heat spread makes dark areas grow. A **single light dot between dark modules is the first thing to fill in**. That is why 1 dot/module is excluded, and why more dots per module help: the same growth is a smaller fraction of a bigger module.
- The 450 has a **Barcode and Graphics mode, `ESC i`, 300 × 600 dpi**. "For better accuracy of dot placement and sizing … the printer steps half as far when printing each dot line … This mode may improve print quality of smaller barcodes" ([LW450, p. 11 and p. 18][LW450]). The designer prints in the 300 × 300 text mode with normal density ([v1-spec](../v1-spec.md) §5 Image, item 9). Switching modes is a print-contract change and out of scope for #89; it belongs with #75. It applies only to the Label printer.
- Whole dots: the Barcode Element must draw every module as an integer number of dots on both axes. Paper rows are 300 dpi in both directions in text mode, and tape rows are 180 dpi along and across ([v1-spec](../v1-spec.md) §4–5), so the modules come out square.

## 3. Version per link length and ECC

A pasted link is mixed case (paths are case-sensitive), so it is encoded in **byte mode**. Byte-mode capacities for versions 1–10 are from the standard's capacity table as reproduced by [Thonky][THONKY]. I cross-checked them against the data codeword counts: capacity = data codewords − 2 for V1–9 (4-bit mode and 8-bit count indicator) and − 3 for V10 (16-bit count).

| Version | Modules | L | M | Q | H |
|---|---|---|---|---|---|
| 3 | 29 | 53 | 42 | 32 | 24 |
| 4 | 33 | 78 | 62 | 46 | 34 |
| 5 | 37 | 106 | 84 | 60 | 44 |
| 6 | 41 | 134 | 106 | 74 | 58 |
| 7 | 45 | 154 | 122 | 86 | 64 |
| 8 | 49 | 192 | 152 | 108 | 84 |

The smallest version that holds the link:

| Link length | ECC | Version | Modules (symbol) | Modules incl. quiet zone |
|---|---|---|---|---|
| 40 | L | 3 | 29 | 37 |
| 40 | **M** | **3** | **29** | **37** |
| 40 | Q | 4 | 33 | 41 |
| 70 | L | 4 | 33 | 41 |
| 70 | **M** | **5** | **37** | **45** |
| 70 | Q | 6 | 41 | 49 |
| 100 | L | 5 | 37 | 45 |
| 100 | **M** | **6** | **41** | **49** |
| 100 | Q | 8 | 49 | 57 |

## 4. Physical size

Side length in mm **including the 4-module quiet zone**, with the symbol alone in brackets. 1 dot = 0.0847 mm at 300 dpi and 0.1411 mm at 180 dpi.

| Version | Modules incl. QZ (symbol) | 300 dpi, 1 dot | 2 dots | 3 dots | 4 dots | 180 dpi, 1 dot | 2 dots | 3 dots | 4 dots |
|---|---|---|---|---|---|---|---|---|---|
| 3 | 37 (29) | 3.1 (2.5) | 6.3 (4.9) | 9.4 (7.4) | 12.5 (9.8) | 5.2 (4.1) | 10.4 (8.2) | 15.7 (12.3) | 20.9 (16.4) |
| 4 | 41 (33) | 3.5 (2.8) | 6.9 (5.6) | 10.4 (8.4) | 13.9 (11.2) | 5.8 (4.7) | 11.6 (9.3) | 17.4 (14.0) | 23.1 (18.6) |
| 5 | 45 (37) | 3.8 (3.1) | 7.6 (6.3) | 11.4 (9.4) | 15.2 (12.5) | 6.3 (5.2) | 12.7 (10.4) | 19.1 (15.7) | 25.4 (20.9) |
| 6 | 49 (41) | 4.1 (3.5) | 8.3 (6.9) | 12.4 (10.4) | 16.6 (13.9) | 6.9 (5.8) | 13.8 (11.6) | 20.7 (17.4) | 27.7 (23.1) |
| 8 | 57 (49) | 4.8 (4.1) | 9.7 (8.3) | 14.5 (12.4) | 19.3 (16.6) | 8.0 (6.9) | 16.1 (13.8) | 24.1 (20.7) | 32.2 (27.7) |

## 5. What fits

"Symbol in band" means the quiet zone across is allowed to fall on the blank media outside the printable band (§1). That margin is wider than 4 modules in every row marked ✓.

### Half of a 54 × 101 mm label (608 × 554 dots, 51.5 × 46.9 mm)

Everything fits, even with the quiet zone inside the band. At the recommended 4 dots, the largest version with its quiet zone inside the half is **V28**. So the half label limits the module size, not the version:

| Link (ECC M) | Version | At 4 dots (default) | Largest whole-dot module in 554 dots, incl. QZ |
|---|---|---|---|
| 40 | 3 | 12.5 mm | 14 dots = 1.19 mm → 43.9 mm |
| 70 | 5 | 15.2 mm | 12 dots = 1.02 mm → 45.7 mm |
| 100 | 6 | 16.6 mm | 11 dots = 0.93 mm → 45.6 mm |

Since bigger reads better ([Denso][DWCELL]), a Template should give its QR code the largest size its layout leaves, never less than 4 dots. Around 20–25 mm (5–6 dots for 100 characters at M) leaves the other ~25 mm of the half for text.

### 12 mm tape (64 dots = 9.03 mm across)

| Dots/module | Largest version, QZ in band | Largest version, symbol in band | 40 chars M (V3) | 70 chars M (V5) | 100 chars M (V6) |
|---|---|---|---|---|---|
| 1 (0.14 mm) | 9 | 11 | excluded (1 dot) | excluded | excluded |
| **2 (0.28 mm)** | 1 | **3** | ✓ 58 dots = 8.2 mm, QZ in tape margin | ✗ | ✗ |
| 3 (0.42 mm) | – | 1 | ✗ | ✗ | ✗ |

The symbol leaves 3 dots inside the band on each side, plus ≈ 10 dots of blank tape, against the 8 dots (4 × 2) the quiet zone needs. That works only if the cassette sits where the PPD says it does. Calibration across (±3.0 mm) shifts the band, so the real print has to check it. **12 mm tape is a "short links only, below vendor guidance" case.** 40 characters at L is also V3; Q is ✗.

### 24 mm tape (128 dots = 18.06 mm across)

| Dots/module | Largest version, QZ in band | Largest version, symbol in band | 40 chars M (V3) | 70 chars M (V5) | 100 chars M (V6) | 100 chars Q (V8) |
|---|---|---|---|---|---|---|
| 2 (0.28 mm) | 9 | 11 | ✓ 8.2 mm | ✓ 10.4 mm | ✓ 11.6 mm | ✓ 13.8 mm |
| **3 (0.42 mm)** | 4 | **6** | ✓ 12.3 mm | ✓ 15.7 mm | ✓ 17.4 mm, QZ in tape margin | ✗ |
| 4 (0.56 mm) | 1 | 3 | ✓ 16.4 mm, QZ in tape margin | ✗ | ✗ | ✗ |

For reference, 19 mm tape (100 dots) holds V4 at 3 dots (40 characters at L/M/Q, 70 at L) and V8 at 2 dots (every case above).

## 6. Recommendation

| Setting | Label printer (300 dpi) | Tape printer (180 dpi) |
|---|---|---|
| Default ECC | M | M |
| Default dots/module | **4** (0.34 mm) | **3** (0.42 mm) |
| Fit warning below | 4 dots | 3 dots |
| Refused below (lower limit) | 2 dots (0.17 mm) | 2 dots (0.28 mm) |
| Quiet zone | 4 modules, may lie on blank media outside the band | 4 modules; across the tape it may lie in the tape margin; along the tape it comes from the length |

- **ECC.** Use M as the default. Offer L as a choice, because it is what fits a 43–53 character link on 12 mm tape or a 63–78 character link in V4. Q and H are rarely worth their size on labels this small.
- **Size.** The Barcode Element snaps to whole dots per module. Its size control steps in whole-dot modules, like the Image's "Sharp" mode in [v1-spec](../v1-spec.md) §5. When the link changes the version, the size in mm changes too, at the same dots per module.
- **Quiet zone.** Do **not** shrink it by default. It needs to be blank, not printable, so it may lie outside the printable band on the label edge or the tape margin. Text, Images and Lines must not enter it; overlap is a fit warning. A smaller quiet zone is outside the standard. Some phone decoders may cope with 1–2 modules, but that is untested here. If the spec ever offers it, it should only warn, as fit warnings never block ([v1-spec](../v1-spec.md) §8).
- **Link too long for the media.** When no version fits at ≥ 2 dots (e.g. 70 characters on 12 mm tape), show a fit warning that names the limit, e.g. "Link too long for 12 mm tape: up to 42 characters". Do not silently drop to 1 dot.
- **Tape types.** White-on-black and white-on-clear print a light-on-dark symbol. ISO allows it (§5.2), but phone reader support is unconfirmed, so warn on those tape types until a real print proves them. Coloured tapes (blue, red, green) lower the contrast; check them in the real print.
- **Later (not #89):** `ESC i` (300 × 600 dpi) and density settings for Designs with a Barcode, under #75.

## 7. What a real print must check

These values stay unverified until the first real print. Keep to one or two real prints per Media: put several sizes side by side on one label or tape.

1. 54 × 101 mm label: one row of the same 100-character link at M at 2, 3, 4 and 6 dots per module. Scan each with an iPhone camera and an Android camera app from about 10–20 cm. Record which read at once.
2. 24 mm tape, black on white: 100 characters at M at 2 and 3 dots.
3. 12 mm tape, black on white: 40 characters at M at 2 dots, at the default calibration. Check that the quiet zone across really falls on blank tape.
4. If 12 mm tape fails, it gets no QR code. The spec then warns "too small for a QR code" on 6, 9 and 12 mm tape.
5. One white-on-black tape sample, to settle the reversed-reflectance warning.

## Sources

[ISO]: https://www.iso.org/standard/83389.html
[ISOPRV]: https://cdn.standards.iteh.ai/samples/83389/27afac12fd40426a9b6e7aa191676ce7/ISO-IEC-PRF-18004.pdf
[DWVER]: https://www.qrcode.com/en/about/version.html
[DWCELL]: https://www.qrcode.com/en/howto/cell.html
[DWCODE]: https://www.qrcode.com/en/howto/code.html
[DWECC]: https://www.qrcode.com/en/about/error_correction.html
[THONKY]: https://www.thonky.com/qr-code-tutorial/character-capacities
[GS1UK]: https://www.gs1uk.org/knowledge-hub/qr-codes-powered-by-gs1/how-big-should-a-qr-code-powered-by-gs1-be
[KEY]: https://www.keyence.com/resources/2d-code-implementation-and-marking-size_689117.jsp
[SATO]: https://www.manualslib.com/manual/1568178/Sato-Cl4nx.html?page=231
[LW450]: https://orcascan.com/guides/files/dymo-labelwriter-450-datasheet-pMc0yVAY4lfZp+02FIvMg-2dcf12e5.pdf
[MLKIT]: https://developers.google.com/ml-kit/vision/barcode-scanning/android

- [ISO/IEC 18004:2024, QR code bar code symbology specification][ISO] (ISO catalogue page) and its [public preview][ISOPRV] (§5.1 basic characteristics, §5.2 reflectance reversal)
- Denso Wave: [versions][DWVER], [module size and printers][DWCELL], [code area and quiet zone][DWCODE], [error correction][DWECC]
- [Thonky, QR character capacities][THONKY] (reproduction of the standard's capacity table)
- [GS1 UK, How big should a QR code powered by GS1 be?][GS1UK]
- [Keyence, 2D code implementation and marking size][KEY]
- [Sato CL4NX operator manual, QR code cell size][SATO]
- [DYMO LabelWriter 450 Series Technical Reference Manual, Rev. 10/09][LW450] (third-party copy of the DYMO PDF; pp. 11, 18, 19 and the "About" and "The Print Head" sections)
- [Google ML Kit, barcode scanning input guidelines][MLKIT]
