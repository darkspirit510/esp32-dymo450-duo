# v1 spec: ESP32 web label designer for the DYMO LabelWriter 450 Duo

An ESP32-S3 (N16R8) joins the home Wi-Fi, serves a DYMO-Label-style web designer, and prints straight to a LabelWriter 450 Duo over USB host. You pick a Media, start from a Template or a blank label, place and fill in Text, Image, Line and QR Elements, set copies and print. The project is built test-first, with a local build and deploy script, OTA updates and a GitHub release pipeline.

This document collects the decisions of two wayfinder maps: *Map: ESP32 web label designer for the DYMO 450 Duo* (#1) and *Map: Element designer with Templates* (#89), which turned the single text block into freely placed Elements and built-in Templates. Each section names the decision tickets it comes from, and those tickets hold the reasoning. Words with a capital letter (Media, Design, Print job, …) are defined in [`GLOSSARY.md`](../GLOSSARY.md).

How to read it:

- **Decided** text comes from a closed ticket.
- **[Default]** marks a detail no ticket settled. This spec sets it so the build has no gaps. All of them are listed again in [Defaults set by this spec](#defaults-set-by-this-spec).
- **[Placeholder]** marks a value the first hardware build slice measures and may change. See [Placeholders](#placeholders-confirmed-by-the-first-hardware-slice).

The Element designer is not built yet: the sections it changes describe the target, and [Suggested build slices](#suggested-build-slices) gives the order that gets there.

## Contents

1. [Scope](#1-scope)
2. [Architecture](#2-architecture)
3. [Printer and USB facts](#3-printer-and-usb-facts)
4. [Media catalogue](#4-media-catalogue)
5. [Design, Elements and Templates](#5-design-elements-and-templates)
6. [Fonts](#6-fonts)
7. [Screens](#7-screens)
8. [Printing: feedback and failures](#8-printing-feedback-and-failures)
9. [Settings panel](#9-settings-panel)
10. [Languages](#10-languages)
11. [Persistence](#11-persistence)
12. [HTTP API](#12-http-api)
13. [Firmware behaviour](#13-firmware-behaviour)
14. [Network: Wi-Fi, Setup mode, hostname](#14-network-wi-fi-setup-mode-hostname)
15. [Device clock](#15-device-clock)
16. [Updates (OTA)](#16-updates-ota)
17. [Repo, stack and build](#17-repo-stack-and-build)
18. [CI and releases](#18-ci-and-releases)
19. [Test strategy](#19-test-strategy)
20. [Placeholders confirmed by the first hardware slice](#placeholders-confirmed-by-the-first-hardware-slice)
21. [Defaults set by this spec](#defaults-set-by-this-spec)
22. [Suggested build slices](#suggested-build-slices)
23. [Sources](#sources)

---

## 1. Scope

### In v1

- **Platforms:** iPad 13" and laptop are primary; the main platform for the Element designer is the Mac (mouse and trackpad). A phone is a fast backup ("works without frustration", not parity). Every screen works in both device orientations.
- **Print orientation:** landscape only.
- **Media picker:** 5 tape widths and 7 paper sizes (see [Media catalogue](#4-media-catalogue)). Choosing a Media picks the Label printer or the Tape printer.
- **A Design is a list of Elements** placed freely in mm on paper and tape: **Text** (multi-line, formatted per Element, optionally inverted), **Image** (several, each possibly an empty slot), **Line** (horizontal or vertical) and **QR code** (a Barcode, paper only). See [Design, Elements and Templates](#5-design-elements-and-templates).
- **Built-in Templates** per paper Media, whose Fields show a Hint and an Example that never print (see [Templates](#templates)). Every Media starts with the *Text* Template, which is today's single text block.
- **Placement by mouse and trackpad:** drag, handles, snapping, nudges, Locked Elements, Undo/Redo for the session.
- **Tape:** Auto length or Fixed length, and a Tape type picker (default black on white).
- **Printer status** and **copies + Print**. Only hard blockers stop printing (see [What blocks Print](#what-blocks-print)).
- **Settings** behind a gear top right: language (English and German, more can be added), rulers, device info, calibration, updates, diagnostics, about.
- OTA updates from GitHub Releases or a file upload. Local build, flash and deploy scripts. TDD for the web app and the firmware.

### Out of scope for v1

From the map's *Out of scope* section; these come back only as a new effort.

- User-saved or user-edited Templates, and Templates for tape beyond *Text* (#89).
- Recently printed labels and saved labels.
- 1D barcode symbologies (the Barcode model only leaves room for them), and QR codes on tape of any width (#109). An uploaded barcode prints as an Image; recognising and redrawing it is *Barcode from a picture: upload, detect and rebuild* (#75).
- Date and counter fields, rotated Elements, rectangles, frames, arrows, diagonal Lines, clip-art, tape border.
- Multi-select, grouping and hidden Elements; word wrap in Text; formatting single characters (#92).
- Rotating, inverting, cropping or pasting an Image.
- Precision touch, its on-device tuning and phone sheets for Elements: *Touch UX for the Element designer on iPad and phone* (#108). Until then a finger gets the mouse behaviour with larger targets, and the phone keeps its single-Text sheets ([Phone layout](#phone-layout)).
- Typed X/Y/W/H fields (#94, #107).
- A Design running on across several paper labels: *Print a long Design across several paper labels* (#76).
- Portrait print orientation.
- PWA or offline mode. Plain HTTP can't offer it; a home-screen bookmark still works.
- An in-app editor for custom Media sizes. New Media ship with a release.
- Access control on the LAN. Kept as a follow-up in *Configurable authentication* (#26).
- Inch units. v1 shows cm and mm only.
- Changing Wi-Fi from Settings while connected. Forget Wi-Fi, then Setup mode, is the only way.
- A browser web flasher (ESP Web Tools), image signing, anti-rollback eFuses, release channels or prereleases, and GitHub tokens on the device.
- Media mismatch detection. The printer reports neither the loaded label size nor the cassette width, and the lid state isn't visible.
- A "New" or clear action for the Design. Applying the *Text* Template clears a paper label (#95).

## 2. Architecture

```
 iPad / laptop / phone (browser)                 ESP32-S3 N16R8                      LabelWriter 450 Duo
 ┌───────────────────────────────┐   HTTP    ┌──────────────────────────────┐  USB  ┌──────────────────┐
 │ Preact SPA                    │ ───────▶  │ esp_http_server: SPA + /api  │ host  │ if 0: Label      │
 │ Media catalogue (TS)          │           │ Job runner + DYMO encoder    │ ────▶ │ if 1: Tape       │
 │ FitModel → render → rasterize │ ◀───────  │ Status poller (one printer)  │       └──────────────────┘
 │ packed 1-bit rows             │  ~1 s poll│ NVS settings, logs, OTA, NTP │
 └───────────────────────────────┘           └──────────────────────────────┘
```

- **The browser owns the Media catalogue, text layout and rendering.** It renders the Design to a 1-bit raster at the printer's resolution and sends packed rows.
- **The ESP32 owns the DYMO byte stream.** It wraps the rows in the DYMO protocol, applies Calibration offsets, repeats copies, and runs one Print job at a time. It has no Media list. It only checks head limits.
- The SPA is embedded in the firmware app image, so UI and firmware always match and roll back together. There is one Version for both.
- Device settings live in NVS on the ESP32 and Browser settings in localStorage ([Persistence](#11-persistence)).

Sources: *How the media catalogue is defined and extended* (#8), *Browser to ESP32 API contract* (#11), *OTA updates and GitHub release builds for ESP-IDF* (#5).

## 3. Printer and USB facts

Measured on the real 450 Duo with a native ESP-IDF USB host app (*Native ESP-IDF driver spike on the real printer*, #7).

### Descriptors (VID:PID `0922:0023`)

USB 2.0 full speed, one configuration, self-powered.

| Printer | Interface | Class | Bulk IN | Bulk OUT | MPS |
|---|---|---|---|---|---|
| Label printer | 0 | 7/1/2 (printer, bidirectional) | `0x82` | `0x02` | 64 / 64 |
| Tape printer | 1 | 7/1/2 | `0x85` | `0x05` | 64 / 64 |

**Read the endpoints from the descriptor; never hard-code them.** An older Duo model used different endpoints.

- `GET_DEVICE_ID` (`A1 00`) puts the interface number in the **high byte** of `wIndex` (`0x0100` for tape). The model strings end in `… Label` and `… Tape`.
- `ESC V` returns 10 bytes on both printers.

### Status bytes

`ESC A` returns **1 byte on both printers**, not the 8 bytes the Tech Ref describes for tape.

| Printer | State | `ESC A` | `GET_PORT_STATUS` | Visible while idle |
|---|---|---|---|---|
| Label | ready, paper loaded | `03` | `18` | yes |
| Label | paper removed | `03` (unchanged) | `18` | **no** |
| Label | job sent with no paper | `a1` after the feed attempt | `38` | only after a job |
| Tape | ready, cassette in | `c0` | `18` | yes |
| Tape | cassette removed | `80` within 1 s | `18` | **yes** |

- **Tape:** a missing cassette shows while idle. A tape job sent with no cassette is **held** by the printer (the bulk OUT stalls) and printed once the cassette is back.
- **Label:** no paper reads as ready. The job is accepted at once, the feed fails, and then the status becomes `a1`. The job is **dropped**, so a retry must re-send it.
- The lid state is not visible. The 450 Duo reports neither tape width nor label size.

### Driver rules

1. **Never cancel a pending bulk IN transfer.** It desyncs the data toggle, and every later reply is silently dropped. Keep one IN transfer pending per printer at all times and resubmit it from its callback. Send `CLEAR_FEATURE(ENDPOINT_HALT)` on all four bulk endpoints once at attach, before any bulk traffic.
2. **Poll the status of one printer only.** Alternating `ESC A` between the two stalls the tape replies for about 10 s and loses most of them. Polling one printer was 3569/3569 over 1 h.
3. **Keep at most one `ESC A` unanswered.** After both printers were polled, the Tape printer holds its next reply until about 10 s after the last `ESC A` it got. Asking again every second restarts that wait, so the tape stayed silent for up to about 100 s, until its input buffer filled (#65). The next `ESC A` goes out after the reply, or after 15 s without one.
4. **Start every job with `ESC @`**, never the 156×`ESC` resync burst. The burst stops label `ESC A` from answering until a reset.
5. `ESC A` shares the bulk OUT pipe with job data, so a printer's status can't be read while its job is blocked. `GET_PORT_STATUS` on EP0 still answers, but only flags label paper-out, never a missing cassette.
6. **No USB transfer is ever aborted**, including by Cancel ([Cancel](#cancel)).

## 4. Media catalogue

Source: *How the media catalogue is defined and extended* (#8).

- A typed TypeScript module in `web/`, not JSON (JSON can't hold the product-number comments): a `const` array of `Media` and a `TapeType` array. A Vitest test checks every entry.
- **New Media come only from a developer with a new release.**
- **IDs are stable slugs based on size**, never renamed once released: `tape-6`, `tape-9`, `tape-12`, `tape-19`, `tape-24`, `paper-28x89`, … Saved state (Last printed Media, Calibration offsets) refers to them.
- **Picker order = list order.** The first entry is the fallback Media ([Last printed Media](#last-printed-media-device-setting)).

### Fields

Per Media:

- `id`: the slug
- `kind`: `paper` | `tape`, which also picks the printer
- `name: { en, de }`, falling back to `en` for a missing language
- display size in mm
- PPD geometry **kept verbatim** from DYMO's PPD (`pageSize` and `imageableArea` in points), with the PPD file and line in a comment
- tape only: the tape width in mm
- product numbers as a **code comment only**

Per Tape type: `id`, the `ESC C` code, `name: { en, de }`. German names are DYMO's own PPD translations.

A tested function derives dots from the PPD geometry: **300 dpi** on the Label printer, **180 dpi** on the Tape printer. Tests pin known values, e.g. 12 mm tape → printable band 9.0 mm = 64 dots.

Not in the catalogue: Calibration offsets, tape length limits (a global rule), thumbnail images (drawn from the dimensions), DYMO's paper categories, durable vs standard stock.

### v1 entries

| ID | Name (en / de) | Product number (comment and README) |
|---|---|---|
| `tape-6`, `tape-9`, `tape-12`, `tape-19`, `tape-24` | 6 / 9 / 12 / 19 / 24 mm tape | D1 SKUs are per colour, e.g. 45010–45021 for 12 mm |
| `paper-28x89` | Address / Adresse | 99010 |
| `paper-36x89` | Large address / Adresse (groß) | 99012 |
| `paper-25x54` | Return address / Absender | 11352 |
| `paper-54x101` | Shipping / Versand | 99014 |
| `paper-59x102` | Large shipping / Versand (groß) | 30256 |
| `paper-59x190` | Lever arch / Ordnerrücken | 99019 |
| `paper-51x89` | Appointment card / Bestell-/Visitenkarte | 30374 (EU S0929100) |

Each paper SKU is confirmed against its `*PageSize` line in `lw450dl.ppd` (FileVersion 3.1); the catalogue module names the lines.

The 59 × 190 Media's German name was "Bestätigung", a mistranslation; it becomes **"Ordnerrücken"** with its id unchanged (#109). Templates live in their own catalogue module beside this one ([Templates](#templates)).

**Tape types:** all 13 DYMO tape types (`*DymoTapeColor` 0–12 in `lw450dt.ppd`), with no per-width filtering. Default: 0, "Black on White or Clear".

The picker shows a to-scale drawing with name and size, e.g. "Address · 28 × 89 mm". It shows **no product number**. The README lists every Media with its product numbers.

### Adding a paper size

1. Find the SKU's `*PageSize` and `*ImageableArea` lines in `lw450dl.ppd` (tape: `lw450dt.ppd`).
2. Add an entry: slug ID, `en`/`de` names, PPD values verbatim, and a comment with the product number(s) and PPD line.
3. Add a row to the README's media table.
4. Add a test case that pins the derived dots and page length.
5. Release (local deploy, or merge to main for OTA).

## 5. Design, Elements and Templates

Sources: *Text fit and tape auto-length rules* (#10) for text fit; *Element model* (#92), *Label layout with Elements* (#93), *Placing Elements by mouse and touch* (#94), *Templates: catalogue, picker, hints and placeholders* (#95), *Draft v2 and legacy Designs* (#96), *Filament spool half layout* (#104), *Test-print QR sizes on the real printer* (#99) and *Wording of the Element designer (en + de)* (#109) for the rest. The pure `FitModel` module (no DOM, text measurement injected) is the starting point; it splits into a label-level layout and a per-Element fit ([Model split](#model-split)).

### Elements

- A **Design** is an ordered list of Elements plus the tape length setting, without its Media. It may be empty. Stacking order is list order, last on top.
- Every Element is `{id, kind, x, y, w, h, locked}` in mm, plus its kind's properties. `kind` is a closed set: `text | image | line | barcode`. The origin is the top-left of the **whole Media** in print orientation (the leading edge on tape), not the printable area. Snapping to dots happens only when the raster is drawn. Boxes are at least 1 mm on each side, except a Line's thickness. No rotation.
- One Element is selected at a time. The selected one can go **To front** or **To back** (no one-step moves, no layers panel), be **Duplicated** or **Deleted**.
- **Locked:** a Locked Element can be selected, filled in and formatted (text, picture, QR data), but not moved, resized, duplicated, deleted or restacked, and shows no handles. Template Elements start Locked, except the *Text* Template's Text on tape. Elements the user adds, and duplicates, start unlocked. The padlock in the toolbar's arrange group flips the selected Element; the flag is stored in the Draft.

**Text:** text, font, bold, italic, underline, size in pt, fit mode (None / Fit / Shrink to fit), horizontal alignment (Left, Centre, Right, Centre block), vertical alignment (Top, Middle, Bottom), **invert**, and **auto width** (tape, see Auto width under [Layout and printing](#layout-and-printing)). Invert fills the whole box black and draws the text white, with no padding setting. The [text fit rules](#text-fit) apply inside the Element's own box.

**Image:** a picture (session-only, replaceable) and Sharp / Photo, see [Image](#image). A Design may hold several, and an Image may have no picture yet (an **empty slot**).

**Line:** horizontal or vertical, stored as a box (long side = length, short side = thickness) plus its orientation. Thickness 0.1–5 mm in 0.1 mm steps, default 0.5 mm, never drawn thinner than 1 dot. Style solid, dashed or dotted. No arrows, diagonals, rectangles or frames.

**Barcode:** `{symbology, data, options}`. `symbology` is `'qr'` only; 1D symbologies would later add values, not kinds. QR options: error correction L / M / Q / H, default **M**. There is no human-readable text, and data may be empty. The UI says "QR code" and never "Barcode" while QR is the only symbology. See [QR code](#qr-code).

**New Elements**

| | Paper | Tape |
|---|---|---|
| Where | centred in the printable area, capped to it | appended 2 mm after the right-most Element, filling the printable band's height; with no Element, after the 10.5 mm lead-in |
| Text | 40 × 10 mm, auto width off | band height, auto width on |
| Image | at its picture's aspect ratio, at most 20 mm tall | band height, at its picture's aspect ratio |
| Line | horizontal 30 × 0.5 mm | horizontal, 30 mm long, centred across the band |
| QR code | a 20 mm square | not offered on tape |

- A new Text starts with the [New Design defaults](#new-design-defaults) (Arimo 12 pt, Fit, Centre, Middle), not the last-used formatting.
- **Add Image** opens the file picker first; choosing a picture adds the Image, cancelling adds nothing [Default]. On paper a new Image lands **centred on top** and may overlap a Text, including the frame-following *Text* Template's Text, which keeps following the frame (#107). Docking beside the text and an Ask dialog were rejected.
- **Duplicate** (button or ⌘D): the copy goes 2 mm right and down, clamped into the printable area (on tape it is appended instead), lands on top and is selected. A duplicated Image shares its picture; a duplicated Field keeps its `field` reference.
- **Delete** (button or Delete/Backspace outside text editing) with no confirm. A Locked Element can't be deleted.

### Layout and printing

**Printable area.** One Printable area clips every Design. On paper it is the PPD imageable area; on tape it is the printable band across and, along, only the tape's end (Fixed length or the 325.12 cm maximum). Anything outside it is drawn faded on the canvas and not printed, and a light grey dashed line marks the end it runs past.

**Inset guide.** The old 2.6 mm text-frame inset along the Media becomes a faint dashed **guide** on the canvas. New and Template Elements are placed inside it, snapping uses it, and it never clips.

**Overlap.** Allowed. Elements are painted in list order, last on top:

- plain Text and a Line paint only their black dots, so what lies below shows through;
- inverted Text paints its whole box, a QR code its whole square (quiet zone included, white and black), an Image its whole drawn picture (white included); each knocks out what lies below.

There is no general overlap warning, only "QR code is covered" when anything is painted on top of a QR code.

**Auto width (tape).** A stored per-Text flag. It is on for a new Text on tape, including the *Text* Template's, and off on paper. Resizing the box width by hand turns it off; the **Auto width** toggle in the toolbar turns it back on. It acts only while the tape is on Auto length: the box hugs its widest line, and Fit fills the box height as today; an empty Text keeps its box width [Default]. When an auto-width Text grows or shrinks, every Element whose left edge is at or past the Text's old right edge moves with it, **Locked ones included** (the push is layout, not a user move). Elements that already overlap the Text's span stay put. On Fixed length a real box keeps its width.

**Tape length.**

- **Auto** = right edge of the right-most Element + 2.6 mm margin + 7.9 mm end padding, clamped to **4.00–325.12 cm**. An empty Design gets 4 cm. For the single frame-following Text this is exactly today's rule (widest line + 2 × 2.6 mm + 2 × 7.9 mm).
- The leading side is fixed. New Elements start after the 10.5 mm lead-in, but Elements may be dragged into it and print there.
- Dragging past the end on Auto grows the tape live. On Fixed, the part past the end fades and warns "Element is outside the printable area". At 325.12 cm the tape stops growing and warns the same.
- **Fixed** uses the same clamp (typing 2 cm gives 4.00 cm) and end padding. Lengths are shown in cm with 2 decimals and sent as rows at 180 dpi. The raster covers the whole length, end padding included.

**Warnings** never block printing. They are amber chips in the footer, "{chip} ({count})" when several Elements share one; each offending Element gets an amber outline on the canvas, and clicking a chip selects the first Element it names:

| Chip | When |
|---|---|
| Text is clipped | text doesn't fit its own box |
| Text is too small | strokes under 2 dots: below 9 pt regular or 6 pt bold on 180 dpi tape, below 5.5 pt on 300 dpi paper |
| Element is outside the printable area | partly or wholly; a QR code with data by its modules, so its white quiet zone may run past the printable edge (as in *Filament spools*) |
| QR code may not scan | the thinnest module is under 4 dots |
| QR code is covered | anything is painted on top of a QR code |
| Tape is at its maximum length | 325.12 cm reached |

"Image is clipped" is retired.

**What blocks Print** (with the device blockers in [What blocks Print](#what-blocks-print)):

- **Nothing to print:** no Element would put a single dot on the label. Empty Text (whitespace only), an empty Image slot and a QR code without data print nothing; a Line always prints. An **untouched Template** also counts as nothing to print: its Lines and prefilled captions don't count until at least one Field is filled.
- **QR code too small for its data:** the thinnest module would be under 3 dots.
- There are **no mandatory Fields** and no warning for empty ones: an empty Field prints nothing, because a blank can be intended (e.g. clear filament has no colour code).

**Switching Media.**

- A **single-Text Design** (its only Element is a Text, Field or not) keeps its text and formatting, as today, and becomes the new Media's *Text* Template: its box goes back to `null` (frame-following), lock and auto width take the new Media's defaults, Fit re-fits and None keeps its size and may clip. The tape length setting is kept. A tape Text dragged elsewhere loses that position when it goes to paper and back.
- **Any other Design** resets to a fresh Design for the new Media, behind the Switch-Media confirm when it has content. So switching to tape clears every QR code.

#### Model split

- **Label-level layout:** Printable area, guide, extent, Auto length with the auto-width push, the clamp, warnings and blockers.
- **Per-Element fit:** Text in its box, Image dot size, QR dots per module.
- The label-level layout asks each Element for its fit result and never looks inside it.

### Text fit

These are today's rules, now acting inside each Text's box. For the *Text* Template's frame-following Text the box *is* today's text frame, so legacy prints stay byte-identical ([Draft](#draft-browser-setting)).

1. **No wrapping.** Only Enter starts a new line. Text that doesn't fit is **clipped at its box**, never wrapped or refused.
2. **Line box = 1.15 em** for every font. A block of *n* lines is *n* × 1.15 em tall. (Two lines on 24 mm tape come out about 5 % shorter than in DYMO; that is accepted.)
3. **Printable band** = the PPD imageable area across the Media. **Text frame** = the band, inset **2.6 mm left and right, 0 top and bottom**: the box of a frame-following Text (`box: null`). On tape with Auto length its width hugs the text.
4. **Text fit modes:**
   - **None:** the chosen size.
   - **Fit:** the largest size whose block fits the box height and, when the width is limited (a real box, or the frame on fixed tape or paper), the box width. With auto width the width isn't limited, so Fit fills the height.
   - **Shrink to fit:** the chosen size, made smaller only when it doesn't fit. A Template Field may set a **floor** in the catalogue (`minSize`, 5.5 pt for single-line Fields); below it the text is clipped and warns "Text is clipped". Other Texts have no floor, so legacy prints are unchanged.
5. At 325.12 cm the tape stops growing. None then clips; Fit and Shrink to fit make the text smaller.
6. **Alignment** works inside the box:
   - Horizontal: Left, Centre and Right align each line. **Centre block** centres the widest line and left-aligns the others with it.
   - Vertical: Top, Middle, Bottom place the block in the box.
7. **Size readout:** with Fit or Shrink to fit, the readout shows the size **actually drawn**, to one decimal (e.g. 22.3 pt).
8. **Invert** fills the box black and draws the text white; clipping is unchanged.

**Font sizes offered:** DYMO's 16 sizes 8, 9, 10, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 36, 48, 72 pt, plus A− / A+ steps.

#### New Design defaults

[Default], used for every new Text and for the *Text* Template: Arimo, 12 pt, no bold/italic/underline, horizontal Centre, vertical Middle, fit mode Fit, not inverted; tape length Auto (a Fixed length starts at 4 cm). These match DYMO's Arial 12 pt default; Fit is what DYMO's observed tape behaviour used.

### Image

1. **Source:** a file the user picks or drops (PNG, JPEG, WebP or SVG; on a phone the picker also offers the camera and photo library). It is decoded in the browser and never leaves it. Pictures over 1024 px tall (or 8192 px wide) are scaled down to that; an SVG is drawn 1024 px tall in the proportions of its size or `viewBox`, or square without either. A file the browser can't read shows "Can't read this image" and keeps the picture there was.
2. **In its box:** the picture is drawn **contained**, keeping its aspect ratio and centred. Dragging a corner keeps the aspect ratio. Fit never resizes an Image.
3. **Black and white:** the printer has no grey. Each dot averages the pixels it covers, composited over white.
   - **Sharp** (a new Image starts so), for logos and barcodes: below half grey prints black. When it grows, it grows by **whole multiples of its pixels** (nearest neighbour), so bars keep equal widths; the drawn size snaps down to the next multiple inside the box. Shrinking is free.
   - **Photo:** any size, dithered (Floyd–Steinberg).
4. **Empty slot:** an Image without a picture. It prints nothing and is drawn as a dashed box with a picture icon, its Hint (for a Field) and "Click or drop a picture". It is filled by clicking or double-clicking the selected slot (file picker), by dropping a file on it, or by **Choose picture…**. **Remove picture** turns an Image back into an empty slot.
5. **Not kept:** pictures live in memory only. After a reload each Image is an empty slot with its box and Sharp/Photo; the Draft never holds a picture.
6. The canvas shows the picture as the dots it prints, in the Tape type's ink colour.
7. Printing uses the same 300×300 mode and normal density as text; the barcode modes are left to #75.

The docked Image of v1 (left/right end, height slider, the 2 mm gap that shrank the text frame) is retired. Text + Image prints may differ from v1, which is accepted (#96); there is no golden for them.

### QR code

- **Encoder:** [`uqr`](https://github.com/unjs/uqr) (MIT, about 3.8 KB gzip), behind a small **symbology seam** (symbology, data and options in, a boolean module matrix out), so a 1D encoder can be added later. Byte mode with UTF-8, version chosen automatically. Fallback if `uqr` stalls: vendor Nayuki's `qrcodegen.ts` (MIT). Source: *QR encoder for a 150 KB budget* (#90).
- **The box drives the size.** The box is always square (its 4 corner handles keep it so). The code plus its **4-module quiet zone** always **fills the box**; module edges are rounded to whole dots, so neighbouring modules may differ by one dot. Longer data gives more, thinner modules; the code never shrinks. This holds for every QR code, Field or not.
- **Limits (paper, 300 dpi):** "QR code may not scan" when the thinnest module is under **4 dots** (0.34 mm, reads without problem); Print is blocked under **3 dots** (0.25 mm reads only up close; 2 dots didn't scan). Uneven modules scanned as well as even ones. Source: *Test-print QR sizes on the real printer* (#99), refining *Smallest scannable QR on the 450 Duo* (#91).
- A 20 mm box keeps at least 4 dots per module up to 152 bytes (version 8 at M).
- **Paper only:** the QR Add button is disabled on all tape, with the tooltip "QR codes are for paper labels only".
- **Data** is typed or pasted into the inline Data field in the toolbar; Enter, a click or double-click on the selected QR code focuses it. An empty QR code is drawn as a dashed square with a faint generic QR glyph and its Hint, and prints nothing.
- **QR settings ▾** pop-over: error correction L (7 %) / M (15 %) / Q (25 %) / H (30 %), plus the resulting version, modules and dots per module (read-only).

### Placing Elements

Source: *Placing Elements by mouse and touch* (#94), *Workbench toolbar and Element properties* (#107).

- **Mouse and trackpad: direct manipulation.** Pressing an Element selects it; dragging moves it. Handles resize: 8 on a Text or Image, the 4 corners on a QR code (it stays square), the 2 ends on a Line. A corner of an Image keeps its aspect ratio.
- **A finger gets the same behaviour** with larger targets: handles get a 44 px hit area on a coarse pointer [Default]. Precision touch is *Touch UX for the Element designer on iPad and phone* (#108).
- **Drag threshold:** 3 px for a mouse, 8 px for touch. Below it a press is a tap: it selects, and a tap on an already-selected Text starts typing.
- **Snapping** while moving and resizing, with pink guide lines, to the label's centre lines, the printable edges, the 2.6 mm inset guide, and other Elements' edges and centres. Tolerance 6 px for a mouse and 10 px for touch. Alt bypasses it.
- **Nudge:** arrow keys move 0.5 mm, Shift + arrow 5 mm.
- **Readout:** position and size in a fixed place at the left of the status bar ([Workbench](#workbench-ipad-and-laptop)). There are **no typed X/Y/W/H fields**.
- **Text is typed in its box on the canvas.** Tap or double-click a selected Text, or press Enter, to start typing; Escape ends it.
- **A Locked Element** shows a dashed grey frame with a padlock badge ("Locked") and no handles. A drag on it moves nothing and shows the toast "Locked. Unlock it with the padlock to move or resize it." It can still be typed into. Unlocking and moving the *Text* Template's Text gives it a real box.
- **Undo / Redo** for the session only (not in the Draft): top-bar buttons plus ⌘Z / ⇧⌘Z. A run of nudges is one step, and so is a run of typing in one Text, ended when the selection changes or another kind of edit happens [Default]. Applying a Template is one step.

### Templates

Source: *Templates: catalogue, picker, hints and placeholders* (#95), *Template picker* (#103), *Filament spool half layout* (#104).

**Catalogue.** A typed module beside the Media catalogue, changed by a developer only; there are no user-saved Templates.

- Every Media starts with **Text**: one Text Field with the [New Design defaults](#new-design-defaults), laid out in that Media's text frame (`box: null`). It is the only Template not bound to a Media.
- Every other Template is bound to **exactly one Media**; its mm boxes are drawn for that Media and never scaled. Another size gets its own entry.
- Template ids and Field keys are stable slugs that are never renamed, like Media ids (e.g. `paper-54x101-filament-spools`, key `left-material`).
- Each Field in the catalogue has its kind, box, formatting and `locked` (default true), and per language a **Hint**, an **Example** and an optional **prefill**; plus **single-line** and an optional `minSize` (the Shrink to fit floor).
- Tape keeps only *Text* and shows no picker. The tape Text is unlocked.

| Media | Templates (en / de) |
|---|---|
| every Media | Text / Text |
| Address 28×89, Large address 36×89 | Address / Adresse · Logo + address / Logo + Adresse |
| Return address 25×54 | Return address / Absender |
| Shipping 54×101 | Filament spools (2 per label) / Filamentspulen (2 pro Etikett) · Shipping label / Versandetikett |
| Large shipping 59×102 | Shipping label / Versandetikett |
| Lever arch 59×190 | Lever arch spine / Rückenschild |
| Appointment card 51×89 | Business card / Visitenkarte |

The Elements of each Template are in [Template layouts](#template-layouts).

**Applying** replaces **all** Elements; pictures already added are dropped. The Apply confirm appears only when the Design has content (any text, QR data, picture, or Element the user added), not for an untouched Template or an empty Design. Applying is one Undo step. The picker is described in [Workbench](#workbench-ipad-and-laptop).

**Fields.** An Element seeded from a Template is a **Field**. It stores only `field: {template, key}`; its Hint, Example, prefill, single-line and floor are looked up in the catalogue **in the current UI language** every time they are drawn. If a later release drops a Template, its Elements keep working without hints. Elements the user adds have no `field`; a duplicate keeps it.

**An empty Field** is drawn as an overlay that is never part of the raster:

- Text: the Example is drawn inside the box in grey italic with a dashed blue frame. It disappears on the first character and returns when the Field is emptied. The Hint is a small tag on the box's top edge and the blue **hint chip** in the toolbar ("{hint} · e.g. {example}" while empty, "{hint}" once filled).
- Image slot and QR code: as in [Image](#image) and [QR code](#qr-code); the QR Data field shows the Example as its placeholder.

**Prefill:** a Field may carry a prefilled value that **prints** (static captions). An untouched prefill is stored as `text: null` and drawn from the catalogue in the current language. The first edit copies it into the Element. Clearing it (`""`) shows the Hint and Example, not the prefill. A Field shows either a value or its Hint/Example, never both.

**Single-line Fields:** Enter and Tab jump to the next Field in list order, Shift+Tab to the previous one [Default: list order]; pasted line breaks become spaces. Elements the user adds stay multi-line.

**No required Fields** for now; an empty Field prints nothing ([Layout and printing](#layout-and-printing)).

**Authoring rules** for Template boxes: Elements may cross the inset guide, but **printed content stays about 1 mm inside the printable edge**, leaving room for the along Calibration offset. No Text below 5.5 pt. Fit is checked in the build with the real subset fonts.

#### Template layouts

Boxes are `x, y, w × h` in mm from the Media's top-left in print orientation. All Fields are Locked. Single-line Text Fields (¹) use Shrink to fit with a 5.5 pt floor, aligned left / middle, unless noted. Printable areas are in landscape mm, from the PPD lines in the catalogue. **[Default]** marks the layouts no ticket drew; review or change them in their build slice.

**Filament spools (2 per label)**, Shipping 54×101 (printable x 5.5–99.4, y 1.5–53.0), decided in #104. A vertical dotted cut Line at x 50.5 across the full height; the right half is a copy translated by +47.5 mm, so its logo and Material start as far after the cut (3 mm) as the left QR code's dark modules end before it. Per half, in half-local mm:

| Field | Box | Text |
|---|---|---|
| Brand logo (Image slot) | 6, 2.5, 23.5 × 10 | |
| Link (QR) | 29.5, 2.5, 20 × 20 | quiet zone inside the box |
| Material ¹ | 6, 13.5, 23.5 × 7 | 14 pt bold, inverted |
| Colour ¹ | 6, 23, 42.5 × 6 | 12 pt bold |
| Captions ¹ (prefilled, one per row) | 6, 30 + n × 5.5, 20 × 5.5 (n = 0…3) | 8 pt, `Nozzle:` / `Bed Temp:` / `Drying:` / `RGB:` |
| Nozzle temperature, Bed temperature, Drying, Colour code ¹ | 26, 30 + n × 5.5, 22.5 × 5.5 (n = 0…3) | 8 pt, **right-aligned** |

Each caption is a Field of its own, level with its value, and comes right before it in list order, so Tab goes along the row. (One 4-line caption Text, as #104 drew it, can't meet the 5.5 mm rows: its 1.15 em line box is 3.2 mm at 8 pt.) The left half's content ends 1.9 mm before the cut (the leading 5.5 mm never prints); the right half's QR code box ends at 97.0 mm, inside the printable edge, leaving the wider margin on the right. The empty spool weight was dropped.

**Address** [Default]: Address 28×89 (printable x 5.8–87.4, y 1.5–26.8) and Large address 36×89 (x 6.0–87.4, y 1.5–34.7).

| Field | 28×89 | 36×89 | Text |
|---|---|---|---|
| Name ¹ | 8.5, 2.5, 76.3 × 7.5 | 8.7, 2.5, 76.0 × 10 | bold |
| Street and number ¹ | 8.5, 10.3, 76.3 × 7.5 | 8.7, 12.9, 76.0 × 10 | |
| Town and postcode ¹ | 8.5, 18.1, 76.3 × 7.5 | 8.7, 23.3, 76.0 × 10 | |
| size | 14 pt | 18 pt | |

**Logo + address** [Default], same Media:

| Field | 28×89 | 36×89 | Text |
|---|---|---|---|
| Logo (Image slot) | 8.5, 2.5, 20 × 23.1 | 8.7, 2.5, 28 × 30.8 | |
| Name ¹ | 31, 2.5, 53.8 × 7.5 | 39.5, 2.5, 45.3 × 10 | bold |
| Street and number ¹ | 31, 10.3, 53.8 × 7.5 | 39.5, 12.9, 45.3 × 10 | |
| Town and postcode ¹ | 31, 18.1, 53.8 × 7.5 | 39.5, 23.3, 45.3 × 10 | |
| size | 12 pt | 14 pt | |

**Return address** [Default], Return address 25×54 (printable x 2.6–52.8, y 1.4–24.4): Name ¹ 5.2, 2.5, 45 × 6.9 (bold); Street and number ¹ 5.2, 9.5, 45 × 6.9; Town and postcode ¹ 5.2, 16.5, 45 × 6.9; all 10 pt.

**Shipping label** [Default]: Shipping 54×101 (printable x 5.5–99.4, y 1.5–53.0) and Large shipping 59×102 (x 5.9–100.1, y 1.4–57.7).

| Element | 54×101 | 59×102 | Text |
|---|---|---|---|
| Sender (one line) ¹ | 8.1, 2.5, 88.7 × 5 | 8.5, 2.5, 89 × 5 | 8 pt |
| Solid Line, 0.3 mm, Locked | 8.1, 8.5, 88.7 × 0.3 | 8.5, 8.5, 89 × 0.3 | |
| Name ¹ | 8.1, 12.5, 88.7 × 13 | 8.5, 12.5, 89 × 14.5 | bold |
| Street and number ¹ | 8.1, 25.5, 88.7 × 13 | 8.5, 27.0, 89 × 14.5 | |
| Town and postcode ¹ | 8.1, 38.5, 88.7 × 13 | 8.5, 41.5, 89 × 14.5 | |
| recipient size | 24 pt | 26 pt | |

Fit checked with the real fonts (#120): every Example prints at its full size, except "Sampletown AB1 2CD" on 59×102, which shrinks to 25.4 pt. The boxes stay as drawn.

**Lever arch spine** [Default], Lever arch 59×190 (printable x 5.7–188.6, y 1.4–57.7): Title 8.3, 2.5, 177.7 × 36, bold, Fit, centre / middle, multi-line; Subtitle 8.3, 40.5, 177.7 × 16, Fit, centre / middle, multi-line.

**Business card** [Default], Appointment card 51×89 (printable x 9.5–87.4, y 3.1–49.8):

| Field | Box | Text |
|---|---|---|
| Logo (Image slot) | 12.1, 4.1, 20 × 20 | |
| Name ¹ | 35, 6, 49.8 × 7 | 14 pt bold |
| Role ¹ | 35, 13, 49.8 × 5 | 10 pt |
| Phone ¹ | 12.1, 35, 50.7 × 5.5 | 10 pt |
| Email ¹ | 12.1, 41, 50.7 × 5.5 | 10 pt |
| Link (QR) | 64.8, 28.8, 20 × 20 | |

Fit checked with the real fonts (#121): the spine's Title fills its box at 88.7 pt with "Invoices" (83.2 pt with "Rechnungen") and the Subtitle at 39.4 pt; every Business card Example prints at its full size. The card's QR code gets 7 dots per module for "https://example.com" and 5 for a typical 46-character link. The boxes stay as drawn.

Hints, Examples and prefills for every Field are in [Wording of the Element designer](#wording-of-the-element-designer).

## 6. Fonts

Source: *Which open fonts to bundle* (#2).

- **Arimo** (Regular, Bold, Italic, Bold Italic): Arial-metric, advance widths identical to Arial in all 4 styles.
- **Archivo Narrow** (Regular, Bold, Italic, Bold Italic): condensed, for tape. Close to Arial Narrow but not a drop-in.
- Both OFL 1.1 with no Reserved Font Name, so they may be subset and stored in firmware.
- **Custom subset:** Latin-1 + ẞ, €, German quotes and dashes. About 10 KB per style, about **84 KB** for both families.
- WOFF2, stored as-is (not gzipped again) in the asset table.
- Each family's `OFL.txt` ships with the app and is shown on the About page.

The font picker offers exactly these two families. Underline is drawn by the renderer.

## 7. Screens

### Workbench (iPad and laptop)

Source: *Editor screen layout for iPad and laptop* (#9), variant A; *Workbench toolbar and Element properties* (#107), variant A "Contextual row"; *Template picker* (#103), variant B.

- **Top bar:** app name on the left; **Undo / Redo** and the settings gear on the right. A dot on the gear signals an available update.
- **Left sidebar, always visible: the media picker.** Two groups, Tape (5 widths) and Paper (7 sizes). Each entry has a to-scale thumbnail, the name and the size in mm. Tape thumbnails take the selected Tape type's colours. One click or tap selects the Media and, with it, the printer.
- **Template flyout** (paper only): hovering over a paper Media (mouse, about 0.3 s) or pressing and holding it (finger, about 0.45 s; moving more than 8 px cancels the hold, so the strip still scrolls sideways) opens a flyout headed "Templates for {media}": each of its Templates with a to-scale preview, its name and its Fields, *Text* first, the one in use marked "In use". It sits beside the entry in the sidebar and under it in the portrait strip. Picking a Template of another Media switches Media and applies it in one step, behind one Apply confirm when the Design has content, as one Undo step. Paper entries carry a small "{n} templates ›" badge so the flyout can be found. A plain click or tap still only selects the Media. Tape gets no flyout or badge.
- **Toolbar row above the canvas**, wrapping onto a second row when narrow (a selected Text takes two rows even at 1280 px, which is accepted):
  - **Add:** Text, Image, Line, QR. QR is disabled on tape, with its tooltip.
  - **Context group** for the selected Element. A Field starts with its blue **hint chip**. Then the kind's controls:
    - **Text:** font · size with A−/A+ · B/I/U (F/K/U in German) · horizontal alignment (Left, Centre, Right, Centre block) · vertical alignment (Top, Middle, Bottom) · fit (None / Fit / Shrink to fit) · **Invert** · **Auto width** (tape only)
    - **Image:** Choose picture… / Replace picture… · Remove picture · Sharp / Photo
    - **Line:** Horizontal / Vertical · Solid / Dashed / Dotted · Thinner / Thicker in 0.1 mm steps with the value in mm
    - **QR:** the inline **Data** field and the **QR settings ▾** pop-over
  - **Arrange group**, right-aligned: To front · To back · Duplicate · **padlock** · Delete. All are disabled with nothing selected; on a Locked Element all but the padlock are.
  - **Nothing selected:** Add stays, the context group reads "Select something on the label to change it.", the arrange group is disabled.
- **Canvas:** the label in landscape at true proportions, centred in a dotted grey work area, with **cm rulers along the top and left edges**, starting at 0 at the label's edge, ticks adjusting to the zoom. Rulers follow the Rulers setting. Elements are selected, moved and typed into **directly on the label** ([Placing Elements](#placing-elements)); the dashed inset guide, snapping guides, Field overlays and amber outlines are drawn here and never printed. Long tape scrolls sideways.
- **Status bar below the canvas:** on the left the **readout**, e.g. `x 4.1  y 1.5 · 80.8 × 25.0 mm`, plus the size in pt with the drawn size for a Text, the dots per module for a QR code, or the thickness for a Line; with nothing selected, the label's size. Then the selected Media; for tape also the Tape type picker and Length Auto/Fixed with the cm value (read-only when Auto).
- **Footer:** printer status on the left (printer name, a dot, text). On the right, the summary line ("N labels will be printed." or why printing is blocked) with the amber warning chips, copies −/+, and a large Print button.
- **Portrait and narrow windows:** the sidebar becomes a horizontal strip of media thumbnails under the top bar. Everything else keeps its order.

### Phone layout

Source: *Workbench layout on a phone* (#23), variant B "Canvas + sheets".

**Applies when the viewport's shorter side is below 600 CSS px**, in both orientations. Larger screens, including iPad mini portrait, keep the Workbench.

**Until *Touch UX for the Element designer on iPad and phone* (#108)**, the phone keeps its single-Text sheets: it offers **no Templates** (the Template row of *Template picker* moves into #108) and no Add for Line or QR. It still renders and prints **any** Design, since a narrow laptop window can hold one: a tap selects an Element with the mouse behaviour, the Format sheet acts on the selected Text (or the only one), and the Image sheet on the selected Image (or the only one).

Portrait:

- **Top bar:** a media button on the left (to-scale thumbnail and the Media name, e.g. "Tape 12 mm") and the gear on the right.
- **Canvas:** the label at true proportions fills the rest of the screen. Rulers follow the Rulers setting. You type on the label. The size readout and fit chips sit in the canvas's bottom corner. Long tape scrolls sideways.
- **Bottom sheets** open above the bottom bar and keep the label visible. Each has a grab handle and a close button; only one is open at a time.
  - **Media** (from the top-bar button): Tape and Paper groups as a 3-column grid of to-scale thumbnails. Choosing one closes the sheet.
  - **Format:** Font, Size (A−, sizes, A+), B/I/U, horizontal alignment, vertical alignment and text fit, as labelled rows with 44 px targets.
  - **Format** also gets Invert and, on tape, Auto width.
  - **Image:** Choose picture… / Replace picture…, Remove picture and Sharp / Photo as labelled rows with 44 px targets. A new Image is added as on the Workbench ([New Elements](#elements)); the old end and height rows are gone.
  - **Tape** (tape Media only): Length Auto/Fixed with the cm value, and the 13 Tape types as swatches with names.
- **Status line** above the bottom bar: the printer pill ("Tape printer · Ready") and the summary or the reason printing is blocked.
- **Bottom bar:** Format, Image and Tape tab buttons, copies −/+, and a wide Print button. Progress, Cancel and ✓ replace the button as on the Workbench.
- **While typing:** the sheet, status line and bottom bar hide. Only the top bar (with **Done** in place of the gear) and the label stay above the keyboard. Done, or a tap beside the label, ends typing.

Landscape:

- The sheet becomes a fixed side panel on the right (Format by default; Image, Tape and Media switch it). The status line, Format/Image/Tape tabs, copies and a full-width Print sit at the panel's foot. Top bar and canvas fill the left.
- While typing, the side panel hides and the label gets the full width.

## 8. Printing: feedback and failures

Source: *Print feedback and failure handling* (#19), building on *Browser to ESP32 API contract* (#11).

### What blocks Print

Only hard blockers grey out Print; the summary line says why.

| Blocker | Shown as |
|---|---|
| Status poll fails | "Device offline" in the printer status |
| `connected: false` (450 Duo unplugged or off) | "Printer disconnected" |
| `busy` (a job or an update is running, on any device) | "Printer busy" |
| No Element would print a dot, or an untouched Template ([Layout and printing](#layout-and-printing)) | "Nothing to print: fill in the label or add something" |
| A QR code's thinnest module would be under 3 dots | "QR code too small for its data" with "Make the box larger or shorten the data." |

**No cassette does not block.** It shows ahead of time in the printer status, and pressing Print opens the waiting dialog. Warnings never block, and neither do empty Fields.

During an update, failed polls show "Restarting…" for up to 90 s instead of "Device offline" ([Updates](#16-updates-ota)).

### Tape: waiting for media

When the Tape printer reports `no-cassette`, the job waits in ESP32 memory (`waiting-for-media`). A **modal dialog** reads roughly: *"Please insert tape. Once inserted, print will start. Otherwise, press cancel."* It has **no timeout**. Every open device shows the waiting state with Cancel, so a forgotten job can always be cleared. Inserting the cassette starts the job.

Accepted gap: if the cassette is pulled while the job is being sent, the printer holds the job and prints it once the cassette is back. Cancel can't reach it then.

### Label: paper-out

A label job never waits. Paper-out only shows after the job, as `failed` / `paper-out`, once the **settle window** has passed (2 s: paper-out showed 0.74 s after the job started on the real 450 Duo, plus headroom).

### Progress

While a job runs, the Print button becomes "Printing 2 of 5" with Cancel, and copies and Print are greyed out. Other devices show only "Printer busy" in place of the summary line. Progress counts copies sent, not bytes.

### Cancel

Offered while waiting for media **and while running**. A running job stops **after the current copy**; a copy in flight always finishes. Pressing it turns the button into a greyed-out "Cancelling…" at once, until the job ends, so the wait for the copy in flight doesn't look like an ignored click (#43). Afterwards a neutral grey banner says "Cancelled: 2 of 5 printed" with Dismiss and no Retry. Copies keep their value.

### Failure

`paper-out` and `printer-disconnected` show an **inline red banner** above the footer (not a modal) with the translated code, e.g. "3 of 5 labels not printed", plus **Retry** and **Dismiss**.

- Retry re-sends the **raster snapshot** taken when Print was pressed, for `copies − copiesSent` copies. The copy that failed counts as not sent.
- Banner and Retry appear **only on the device that sent the job**, because only it holds the snapshot. Other devices return to idle. A failure from a closed tab can still be looked up in the Job history.
- **Any edit to the Design or change of Media** dismisses the banner and drops the snapshot, so Retry always prints what is on screen.

### Success

The Print button shows ✓ "Printed" for about 1.5 s, then copies reset to 1 and the summary line returns. The Design and its Draft stay.

### Summary line and copies

- "1 label will be printed." / "N labels will be printed." (plural via `Intl.PluralRules`).
- Copies range **1–99** [Default].
- Warnings sit as amber chips next to the summary line, with detail on hover or tap ([Layout and printing](#layout-and-printing)). No confirmation is needed.

## 9. Settings panel

Source: *Settings menu contents and language-file format* (#15), with the sections filled by #16, #18, #27, #30.

The gear opens a panel that slides in from the right and closes with ✕ or a tap outside. The Design stays visible behind it. Sections in order:

1. **Language:** each language under its own name ("English", "Deutsch").
2. **Editor:** Show rulers (on/off, default on). Units are cm/mm only.
3. **Device:** fetched each time the panel opens.
   - Hostname (editable), IP, connected SSID with signal strength, MAC.
   - **NTP server:** one hostname/IP field. Empty shows "Automatic", with the server in use as placeholder. Saving restarts SNTP without a reboot. Not locked while `busy`.
   - **Time** (read-only): "Time: synced via NTP (server) · 2 min ago", "Time: from browser" or "Time: unknown".
   - **Forget Wi-Fi**, after a confirmation dialog ("The device will leave the network and open DYMO-Setup-XXXX").
   - Hostname edits and Forget Wi-Fi are disabled while `busy` ("Wait until printing finishes").
4. **Printer calibration** ([below](#printer-calibration)).
5. **Updates** ([Updates](#16-updates-ota)). Shows a dot when an update is available.
6. **Diagnostics** ([below](#diagnostics)).
7. **About:** the single **Version**, the repository link, and the font licences (OFL.txt).

There is no default-media setting; [Last printed Media](#last-printed-media-device-setting) covers it.

### Printer calibration

Source: *Calibrating and storing per-media alignment offsets* (#16).

**What an offset is**

- **One Calibration offset per Media**, keyed by slug. A Media never calibrated uses 0.
- **Across** the Media for both printers. **Along the feed for the Label printer only** (top-of-form shift). Tape has no along offset.
- Entered and shown in **mm, step 0.1, limited to ±3.0 mm**. Stored as **integer dots** at the printer's resolution (300 dpi paper, 180 dpi tape), rounded to the nearest dot.
- A positive across offset moves the print towards the side the Test pattern marks "+".

**Where it's applied: in the ESP32 encoder**, not the browser raster. The preview and the PBM goldens stay ideal, and the print API doesn't change.

- Across: each row shifts by whole dots, padded with blank bits on one side and **clipped silently at the head edge** (672 dots label, 128 dots tape). Positive is towards the head's higher dots. The row sent widens by whole bytes to keep the moved dots (on tape `ESC B` moves with it); a zero offset sends exactly the bytes it always did.
- Along (paper only): blank leading rows are added (positive) or leading rows dropped (negative).
- A job reads its offset when it starts.

**Test pattern.** For each Media the browser rasterizes a Test pattern like any Design and sends it as a normal Print job, with the current offset applied. It has:

- a centre line;
- a mm scale across the width, ticks every 0.5 mm, numbered;
- an asymmetric marker ("F↑ +" in one corner), which also settles label bit order and mirror direction;
- on paper, a matching scale along the feed near the top edge.

On tape it is 6 cm long. The scales count from the centre line ("+" towards the marked side) and, on paper, from the middle of the label ("+" towards the trailing end). Folded in half, the Media shows the value to read off at the fold. That value is entered as a **correction added to the stored offset**; then print again to check.

NVS keeps all offsets as one blob in the `calibration` namespace (a slug can be longer than a 15-character NVS key). Test-pattern jobs are ordinary jobs (they count for Last printed Media and the Job history).

**The section:** the Media catalogue as a list with each Media's offsets in mm (across, plus along for paper). Selecting a Media shows **Print test pattern**, the correction field(s) with **Apply**, and **Reset to 0**. The whole section is **disabled while `busy`**.

### Diagnostics

Source: *Device logs and diagnostics in the browser* (#27).

A full-height sub-view inside the panel:

- this boot's **reset reason** (`esp_reset_reason()` mapped to a fixed kebab-case name, see [Diagnostics and logs](#diagnostics-and-logs), and translated) and uptime;
- **Job history** as a table (last 20 Print jobs);
- the **Device log**, newest at the bottom, polled about every 2 s only while the view is open. Each entry takes two lines: time, level and tag small on the first, the message slightly indented across the whole width on the second (#43: one row per entry was unreadable in the panel). Copy log and Download log keep one line per entry. Times follow the [clock rules](#15-device-clock). "… earlier lines discarded" shows when lines were dropped; a changed `bootId` clears the view;
- **Verbose logging** toggle (Debug level until the next reboot, never saved);
- buttons **Copy log**, **Download log (.txt)** (built in the browser from the fetched entries) and **Download last print job**.

Log lines stay in raw English firmware text; only the UI around them is translated. The log and Job history stay viewable while `busy`, and the Verbose toggle stays allowed. Only the last-job download is locked while `busy`.

## 10. Languages

Source: *Settings menu contents and language-file format* (#15).

- One module per language: `web/src/i18n/<code>.ts`, ISO 639-1 codes (`en`, `de`). `en.ts` is the reference; every other language is typed against it, so a missing or misspelled key fails the build.
- **Adding a language:** copy `en.ts`, translate it, add one line to the language list, and add the language to each Media and Tape type `name` in the catalogue (missing names fall back to `en`).
- **Lookup:** an in-house `t(key, params)` with `{name}` placeholders and `{ one, other }` plural entries chosen via `Intl.PluralRules`. No i18n library.
- **Choice:** the first visit takes the first match from `navigator.languages`, falling back to `en`. A manual choice is a Browser setting.
- **Numbers:** `Intl.NumberFormat` in the UI language ("4,00 cm" / "4.00 cm").
- **Error codes from the API** are translated through the language files. The UI never shows a raw code. The translation key is the code itself, quoted (`'no-cassette': …`), and the same holds for `resetReason` names ([Naming](#naming)).

### Wording conventions

Source: *Wording of the Element designer (en + de)* (#109). They apply to every string, now and later.

- English is **British** (Colour, Centre), in sentence case; domain terms are lower-case in the UI.
- German is **impersonal**: infinitives, no "du" or "Sie" ("Protokoll kopieren"). Decimal comma (0,3 mm). B/I/U become F/K/U.
- German terms: Element → Element, Template → **Vorlage**, Field → **Feld**, Line → **Linie**, QR code → **QR-Code**, Image → Bild, an Element's box → **Rahmen**, "e.g." → "z. B.". Locked → **Fixiert**, lock → **Fixieren**, unlock → **Freigeben**.
- "Barcode", "Hint" and "Example" never appear in the UI while QR is the only symbology.
- Warning chips are short sentences in English and short noun phrases in German.
- Examples are dummy values only (Jane Doe, Erika Mustermann, example.com).

### Wording of the Element designer

All strings as en / de, from #109.

**Toolbar row and top bar**

| What | en | de |
|---|---|---|
| Add group | Add | Hinzufügen |
| Add buttons (tooltip) | Text (Add text) · Image (Add an image) · Line (Add a line) · QR (Add a QR code) | Text (Text hinzufügen) · Bild (Bild hinzufügen) · Linie (Linie hinzufügen) · QR (QR-Code hinzufügen) |
| QR disabled on tape | QR codes are for paper labels only | QR-Codes nur auf Papieretiketten |
| Nothing selected | Select something on the label to change it. | Etwas auf dem Etikett auswählen, um es zu ändern. |
| Hint chip, empty / filled | {hint} · e.g. {example} / {hint} | {hint} · z. B. {example} / {hint} |
| Text: Invert (tooltip) | Invert (Print white text on a black box) | Invertieren (Weiße Schrift auf schwarzem Grund) |
| Text: Auto width (tooltip) | Auto width (The box grows and shrinks with the text) | Automatische Breite (Der Rahmen wächst und schrumpft mit dem Text) |
| Image | Choose picture… · Replace picture… · Remove picture · Sharp · Photo | Bild auswählen… · Bild ersetzen… · Bild entfernen · Scharf · Foto |
| Empty Image slot | {hint} · Click or drop a picture | {hint} · Klicken oder Bild hierher ziehen |
| Line | Horizontal · Vertical · Solid · Dashed · Dotted · Thinner · Thicker · {mm} mm | Waagerecht · Senkrecht · Durchgezogen · Gestrichelt · Gepunktet · Dünner · Dicker · {mm} mm |
| QR Data field (placeholder when not a Field) | Data (Link or text) | Inhalt (Link oder Text) |
| QR settings | QR settings · Error correction: L (7 %), M (15 %), Q (25 %), H (30 %) · Version {n} · {m} × {m} modules · {d} dots per module | QR-Einstellungen · Fehlerkorrektur: L (7 %), M (15 %), Q (25 %), H (30 %) · Version {n} · {m} × {m} Module · {d} Punkte pro Modul |
| Arrange | To front · To back · Duplicate · Delete | Nach vorne · Nach hinten · Duplizieren · Löschen |
| Padlock (unlocked ↔ locked) | Lock position and size ↔ Unlock to move or resize | Position und Größe fixieren ↔ Zum Verschieben freigeben |
| Locked badge | Locked | Fixiert |
| Top bar | Undo · Redo | Rückgängig · Wiederholen |
| Locked toast | Locked. Unlock it with the padlock to move or resize it. | Fixiert. Zum Verschieben oder Größe ändern erst mit dem Schloss freigeben. |

Retired keys: "Delete image" / "Bild löschen", the Image end and height (`image.side`, `image.left`, `image.right`, `image.size`, `image.sizeValue`), and the "Image is clipped" chip.

**Warning chips and blockers**

| Chip | en detail | de chip · detail |
|---|---|---|
| Text is clipped | Part of the text doesn't fit its box and will not be printed. | Text abgeschnitten · Ein Teil des Textes passt nicht in seinen Rahmen und wird nicht gedruckt. |
| Text is too small | (today's detail) | Schrift zu klein · (today's detail) |
| Element is outside the printable area | Part of it lies outside the printable area and will not be printed. | Element außerhalb des Druckbereichs · Ein Teil liegt außerhalb des Druckbereichs und wird nicht gedruckt. |
| QR code may not scan | Its dots are small, so some phones may not read it. Make the box larger or shorten the data. | QR-Code evtl. nicht lesbar · Die Punkte sind klein, manche Handys lesen ihn evtl. nicht. Rahmen vergrößern oder Inhalt kürzen. |
| QR code is covered | Something is drawn on top of the QR code. | QR-Code verdeckt · Etwas liegt über dem QR-Code. |
| Tape is at its maximum length | (today's detail) | Band auf Maximallänge · (today's detail) |

- Several Elements on one chip: "{chip} ({count})" in both languages.
- Blocker **Nothing to print**: "Nothing to print: fill in the label or add something" / "Nichts zu drucken: Etikett ausfüllen oder etwas hinzufügen".
- Blocker **QR code too small for its data** / **QR-Code zu klein für seinen Inhalt**: "Make the box larger or shorten the data." / "Rahmen vergrößern oder Inhalt kürzen."

**Templates**

| en | de |
|---|---|
| Text | Text |
| Address | Adresse |
| Logo + address | Logo + Adresse |
| Return address | Absender |
| Filament spools (2 per label) | Filamentspulen (2 pro Etikett) |
| Shipping label | Versandetikett |
| Lever arch spine | Rückenschild |
| Business card | Visitenkarte |

**Fields: Hint · Example** (¹ = single-line)

| Template | en | de |
|---|---|---|
| Text | Text · Type here | Text · Hier tippen |
| Address, Logo + address, Return address, Shipping label recipient | Name ¹ · Jane Doe; Street and number ¹ · 1 Sample Street; Town and postcode ¹ · Sampletown AB1 2CD | Name · Erika Mustermann; Straße und Hausnummer · Musterstraße 1; PLZ und Ort · 12345 Musterstadt |
| Logo slot (Logo + address, Business card) | Logo | Logo |
| Shipping label sender | Sender (one line) ¹ · Jane Doe · 1 Sample Street · Sampletown AB1 2CD | Absender (eine Zeile) · Erika Mustermann · Musterstraße 1 · 12345 Musterstadt |
| Lever arch spine | Title · Invoices; Subtitle · 2026 | Titel · Rechnungen; Untertitel · 2026 |
| Business card | Name ¹ · Jane Doe; Role ¹ · Project lead; Phone ¹ · +49 30 1234567; Email ¹ · name@example.com; QR: Link · https://example.com | Name · Erika Mustermann; Funktion · Projektleitung; Telefon · +49 30 1234567; E-Mail · name@example.com; QR: Link · https://example.com |
| Spool half (both halves alike) | Brand logo; QR: Link · https://example.com; Material ¹ · PLA; Colour ¹ · Red; Nozzle temperature ¹ · 200–220 °C; Bed temperature ¹ · 60 °C; Drying ¹ · 55 °C · 6 h; Colour code ¹ · #RRGGBB | Markenlogo; QR: Link · https://example.com; Material · PLA; Farbe · Rot; Düsentemperatur · 200–220 °C; Druckbetttemperatur · 60 °C; Trocknung · 55 °C · 6 h; Farbcode · #RRGGBB |
| Spool captions (prefilled, printed, one per row) | `Nozzle:` `Bed Temp:` `Drying:` `RGB:`; Hint Caption ¹, no Example | `Düse:` `Druckbett:` `Trocknung:` `RGB:`; Hint Beschriftung |

**Template picker and confirms**

- Badge "{n} templates ›" / "{n} Vorlagen ›". Flyout heading "Templates for {media}" / "Vorlagen für {media}". The Template in use is marked "In use" / "Aktiv".
- **Apply confirm**: "Apply “{template}”?" / "„{template}“ anwenden?"
  - Body: "This replaces everything on the label. You can undo it." / "Das ersetzt alles auf dem Etikett. Lässt sich rückgängig machen."
  - On another Media: "This switches to {media} and replaces everything on the label. You can undo it." / "Das wechselt zu {media} und ersetzt alles auf dem Etikett. Lässt sich rückgängig machen."
  - Buttons: Apply / Anwenden · Cancel / Abbrechen
- **Switch-Media confirm**: "Switch to {media}?" / "Zu {media} wechseln?"
  - Body: "The label will be cleared, because its layout only fits {current}." / "Das Etikett wird geleert, weil sein Aufbau nur auf {current} passt."
  - Buttons: Switch and clear / Wechseln und leeren · Cancel / Abbrechen

**Reload dialog** (Draft for another Media)

- Title: "Continue your last label?" / "Letztes Etikett fortsetzen?"
- Body: "It was made for {draft}. Switch to {draft}, or start a new label on {current}." / "Es wurde für {draft} gestaltet. Zu {draft} wechseln oder auf {current} neu beginnen."
- Buttons: "Switch to {draft}" / "Zu {draft} wechseln" · "Start new" / "Neu beginnen". There is no Cancel.

## 11. Persistence

### Browser settings (localStorage, per browser)

- UI language
- Show rulers
- the Draft

Every read and write is wrapped so a blocked or empty localStorage falls back to the defaults [Default].

### Draft (Browser setting)

Source: *Remembering last-used Media and Tape type* (#32), *Draft v2 and legacy Designs* (#96).

- Restored on reload or reconnect, e.g. after an OTA reboot. Saved on every change. **Survives a successful print.**
- **Format:** the same localStorage key `dymo.draft`, now `version: 2`. After an OTA rollback the older app sees an unknown version and starts fresh, so the Draft is lost once; that is accepted.
- **Stored:** the **Media id** it was made for, the tape length setting (Auto/Fixed and the fixed value), and the Elements in list order. Each Element keeps its `id`, `kind`, box (`{x, y, w, h}` in mm, or `null`), `locked`, an optional `field: {template, key}`, and its kind's properties (Text formatting, invert and auto width; QR `symbology`, `data` and `options`; Line orientation, thickness and style; Image Sharp/Photo).
- **Not stored:** pictures (an Image comes back as an empty slot), Hints, Examples and untouched prefills (`text: null`, looked up in the catalogue), the Tape type (it comes from Last printed Media), the selection, Undo/Redo history and warnings.

**Following the Template catalogue.** A Template's layout can change in a later release, and a Draft made from it takes the change on restore without losing what the user filled in or changed.

- A Field's Element owns its **content**: Text `text` (including an untouched `null` prefill) and QR `data`. Everything else its seed sets (box, `locked`, Text formatting and auto width, QR options, Line orientation and style, Image Sharp/Photo) is the **catalogue's**.
- On save, each Element with a `field` of a Template bound to the Draft's Media also stores `base`: the catalogue's values for it at that time, without its content.
- On restore, each catalogue value whose stored value still equals its `base` was never changed, so it takes the catalogue's value today. A value that differs (the user formatted, unlocked or moved it) is kept. Content is never touched.
- Nothing follows for the *Text* Template (bound to no Media, so legacy prints stay byte-identical), a Field whose Template or key is gone or whose kind changed, a Draft whose Media is not the Template's, or an Element stored without a valid `base` (Drafts saved before this rule).
- `base` is only ever compared, never copied into the Design. Older apps ignore it, so the format stays `version: 2`.

**Validation: damage drops one Element, never the whole Draft.**

- Bad JSON, an unknown version, or `elements` that isn't a list → a fresh Design.
- An Element with an unknown `kind`, an unknown `symbology`, or a box that isn't four finite numbers with `w, h > 0` → that Element is dropped and the rest is kept.
- Any other bad field falls back to its own default (font → Arimo, error correction → M, Line style → solid, `locked` → false, QR `data` → `""`, Image → Sharp).
- Missing or duplicate ids get new ones. A `field` reference to a Template or key that no longer exists stays, just without hints.
- Boxes outside the Printable area are kept: that is a warning, not an error. No notices are shown.

**Frame-following box.** The Text of the *Text* Template stores `box: null`, meaning "this Media's text frame". The box is worked out every time from the Media and tape length exactly as the text frame is today (the band across, the 2.6 mm inset along, the Fixed length, the hug on Auto length). It becomes real mm only when the user unlocks and drags or resizes it; on paper it is Locked, so it stays `null` unless unlocked.

**Media on reload.**

- A **single-Text Design** follows Last printed Media, as today ([Switching Media](#layout-and-printing)).
- Any other Draft whose stored Media differs from Last printed Media opens the reload dialog "Continue your last label?" with **Switch to {draft}** and **Start new**, and no Cancel. Switch changes the Media picker without printing, so Last printed Media is unchanged. Start new resets to the *Text* Template.
- If the stored Media is no longer in the catalogue, the Draft resets without asking.

**Fresh Design (no Draft):** the Media's *Text* Template, one empty Text Field with `box: null` and the [New Design defaults](#new-design-defaults). On paper it is **Locked**; on tape it is **unlocked**, with auto width on and Auto length.

**v1 migration.** A v1 Draft becomes the *Text* Template with its content: one Text Field `{template: 'text', key: 'text'}`, `box: null`. Text, font, B/I/U, size, fit and both alignments are copied, and so is the tape length setting. An empty text becomes `""`, which shows the Hint and Example. v1 has no Media id, so it takes the current Media like any single Text, with that Media's lock and auto width.

**Byte-identical legacy prints.** Guaranteed for **text-only** Designs: all 15 text goldens, the Test patterns and the firmware contract fixture stay unchanged and nothing is regenerated. A test renders every golden case through v1 Draft → migration and checks it is still byte-identical. Text + Image prints may change. New goldens for Element Designs (QR code, Line, inverted Text, one Template) are added on purpose through the `goldens` workflow during the build.

### Device settings (NVS on the ESP32)

| Setting | Survives OTA | Survives Forget Wi-Fi / Wi-Fi reset | Cleared by |
|---|---|---|---|
| Wi-Fi credentials | yes | no (that's the point) | Forget Wi-Fi, Wi-Fi reset, full erase |
| Hostname | yes | yes [Default] | full erase |
| NTP server | yes | yes [Default] | full erase |
| Calibration offsets (own namespace) | yes | yes | full erase |
| Last printed Media | yes | yes | full erase |
| OTA target version (for `lastUpdate`) | n/a | yes | acknowledged by the UI |

OTA never touches NVS. `scripts/flash` keeps NVS; `scripts/flash --erase` wipes the chip and the device boots into Setup mode.

### Last printed Media (Device setting)

Source: *Remembering last-used Media and Tape type* (#32). The designer remembers what was last **printed**, not what was last picked.

1. One entry per printer: the Label printer's Media slug, and the Tape printer's Media slug with its Tape type. A marker records which printer printed most recently.
2. **Written by the ESP32 itself** from the job's `media` and `tapeType` parameters. A job is recorded when it printed **at least one copy**: `done`, or `cancelled`/`failed` after at least one copy. Test-pattern jobs count. A job that never sent a copy records nothing, and picking a Media without printing changes nothing.
3. **Read** once on page load from `GET /api/device` (`lastMedia`). The page opens on the Media of the `latest` printer. It is not in the status poll, never pushed into an open Design, and has no Settings UI.
4. **Nothing stored:** the page opens on the catalogue's first entry. If only one printer has a value, it opens on that one.
5. **Stale value after an update:** a slug no longer in the catalogue falls back silently to the first catalogue entry of the same printer. A Tape type that no longer exists falls back to black on white. The stored value is overwritten by the next print. No alias table.

## 12. HTTP API

### Naming

Source: *API code spelling: kebab-case or snake_case* (#35).

- **Every enumerated string value is lowercase kebab-case**, using only `a–z`, `0–9` and `-`: error codes, `job.state`, printer `state`, `ota.state`, `lastUpdate.result`, the `printer` parameter (`tape`/`label`), `resetReason` and log `level`.
- **JSON keys and query parameter names are camelCase** (`copiesSent`, `tapeType`, `lastSyncAgoS`); **URL path segments are kebab-case** (`/api/device/forget-wifi`).
- Codes describing OTA-specific failures keep the `ota-` prefix. A locked endpoint always answers with the shared `409 busy`, OTA included.
- Each code's translation key is the code itself, quoted in `en.ts` (`'no-cassette': …`); see [Languages](#10-languages).

### Conventions

- Paths under `/api/`. JSON everywhere except the print body and the OTA upload body (raw `application/octet-stream`).
- **No API versioning:** the web app ships in the same image as the firmware.
- **Errors are codes only:** `{ "error": "<code>" }`, translated in the UI. HTTP status per code is in the [error table](#error-codes).
- No authentication in v1.
- The SPA is served at `/` and `/assets/*` from the embedded asset table ([Repo, stack and build](#17-repo-stack-and-build)).

### Endpoints

| Method and path | Purpose | Locked while `busy` | Source |
|---|---|---|---|
| `POST /api/print?…` | start a Print job | yes (`409 busy`) | #11 |
| `POST /api/print/cancel` | cancel the waiting or running job | no | #11, #19 |
| `GET /api/print/last.bin` | one copy's DYMO bytes of the last job | yes (`409 busy`) | #27 |
| `GET /api/status?printer=…&now=…` | poll, about every 1 s | no | #11, #18, #30 |
| `GET /api/device` | device info and Device settings | no | #15, #30, #32 |
| `PUT /api/device/hostname` | set hostname | yes | #15 |
| `PUT /api/device/ntp-server` | set or clear the NTP server [Default path] | no | #30 |
| `POST /api/device/forget-wifi` | clear credentials, reboot into Setup mode | yes | #15 |
| `GET /api/calibration` | all stored offsets | no | #16 |
| `PUT /api/calibration/<slug>` | set one Media's offsets | yes | #16 |
| `POST /api/ota/upload` | upload `firmware.bin` (raw body) | yes | #18 |
| `POST /api/ota/check` | check GitHub now | no | #18 |
| `POST /api/ota/install` | pull and install the latest release | yes | #18 |
| `POST /api/ota/ack` | acknowledge `lastUpdate` [Default] | no | #18 |
| `GET /api/diagnostics` | reset reason, uptime, Job history | no | #27 |
| `GET /api/logs?after=<seq>` | Device log entries after `seq` | no | #27 |
| `PUT /api/diagnostics/verbose` | toggle Verbose logging | no | #27 |

Setup mode serves its own portal pages and a scan list ([Network](#14-network-wi-fi-setup-mode-hostname)); they are not part of the designer API.

### `POST /api/print`

```
POST /api/print?printer=tape&bytesPerRow=8&rows=283&copies=2&media=tape-12&tapeType=0
POST /api/print?printer=label&bytesPerRow=<from PPD>&rows=<n>&copies=1&media=paper-28x89&pageLength=<n>
Content-Type: application/octet-stream
<bytesPerRow × rows bytes>
```

- **Body:** packed 1-bit raster rows, raw bytes. No base64, no multipart. Row 0 is the first row fed. Within a row, bytes go left to right across the head and bit 7 is the leftmost dot; 1 = black [Default]. The per-printer bit order or mirror correction is a constant in the encoder ([Placeholder](#placeholders-confirmed-by-the-first-hardware-slice)), and the contract fixture pins the browser side.
- `tapeType` is the Tape type's `ESC C` code. `pageLength` is the label's length for `ESC L`. `media` is the Media slug, used for the Calibration offset, Last printed Media, the Job history and the `last.bin` file name.
- **Checks before taking the upload:**
  - `bytesPerRow × rows` must equal the body length → `bad-geometry`;
  - the width must fit the head, ≤ 672 dots label, ≤ 128 dots tape → `bad-geometry`;
  - body larger than 368,640 bytes (a 325.12 cm tape: 23,040 rows × 16 bytes, the largest legal job) → `too-large` [Default limit];
  - copies outside 1–99, missing or unknown parameters → `bad-request` [Default];
  - a job or update already running → `busy`;
  - `connected: false` → `printer-disconnected`.
- **What `bad-request` covers** [Default]:
  - Without a valid `printer`, `bytesPerRow` and `rows` there is no geometry to check, so their absence is `bad-request` ahead of `bad-geometry`. `bytesPerRow` or `rows` of 0 is `bad-geometry`.
  - Numbers are plain decimal digits: no sign, no spaces, no hex.
  - `tapeType` (0–255) is required on tape and `pageLength` (1–65535) on paper. Sending the other printer's parameter, repeating a parameter, or an empty pair (`&&`, a trailing `&`) is `bad-request`.
  - `media` must be a slug for the named printer: `tape-…` with `printer=tape`, `paper-…` with `printer=label`, then only `a–z 0–9 -`, at most 32 characters. Values are not percent-decoded.
- **Reply:** `202 Accepted` with `{ "id": "<bootId>-<n>" }`. The job runs in the background. `bootId` is a per-boot code and `n` a counter, so a restart never reuses an ID an open page waits on.

### `POST /api/print/cancel`

- A `waiting-for-media` job is discarded.
- A `sending` job gets a stop flag that the copy loop checks between copies; the copy in flight finishes.
- No USB transfer is aborted.
- With no waiting or running job it is a no-op that returns `200` [Default].
- Reply `202` with `{}` when a job was signalled. The job then ends as `cancelled`.

### `GET /api/status`

Query: `printer=tape|label` (the printer the selected Media needs), `now=<browser epoch ms>` (clock fallback, [Device clock](#15-device-clock)). A missing or unknown `printer`, or a `now` that isn't plain digits, is `bad-request`; other parameters are ignored [Default].

```json
{
  "connected": true,
  "checked": "tape",
  "label": { "state": "not-checked" },
  "tape":  { "state": "ready" },
  "busy": true,
  "job": {
    "id": "b7f2-12",
    "printer": "tape",
    "media": "tape-12",
    "state": "waiting-for-media",
    "copies": 2,
    "copiesSent": 1,
    "error": null
  },
  "version": "142-gabc1234",
  "uptimeMs": 5400000,
  "time": 1795000000000,
  "timeSource": "ntp",
  "update": { "available": true, "latest": "150", "checkedAgoS": 3600 },
  "ota": { "state": "idle", "done": 0, "total": 0, "error": null },
  "lastUpdate": { "result": "ok", "version": "150-gdef5678" }
}
```

- **Only one printer's status is read at a time:** the one named in the request. The other is `not-checked`. If two devices ask for different printers, the ESP32 stays on one for at least about 5 s before switching (design note in [docs/development.md](development.md)). **While a job is waiting or running, the poller stays on the job's printer** [Default].
- `connected: false` when the 450 Duo is unplugged or switched off.
- Tape states: `ready`, `no-cassette`, `not-checked`. Label states: `ready`, `paper-out`, `not-checked`. Label `paper-out` appears only after a failed job and clears by itself when paper is reloaded.
- `busy`: true while a job is `waiting-for-media` or `sending`, or an update is running.
- `job`: the running job, or the most recent one, kept until the next job starts; `null` if none this boot. States: `sending`, `waiting-for-media`, `done`, `failed`, `cancelled` [Default: `cancelled` added for #19's cancel]. `error` is set when failed.
- A label job becomes `done` only after the settle window with no paper-out; otherwise `failed` / `paper-out`.
- `time`: wall-clock UTC in epoch ms [Default format], or `null` with no time source. `timeSource`: `none`, `ntp`, `browser`.
- `update`: from the cached update check. `ota.state`: `idle`, `downloading`, `verifying`, `restarting`; `done`/`total` in bytes; `ota.error` [Default]: why the last update this boot failed (an error code), `null` otherwise, cleared when the next starts. `lastUpdate`: present after an update until acknowledged, otherwise `null`; `lastUpdate.result` is `ok` or `rolled-back`.

### `GET /api/device`

```json
{
  "version": "142-gabc1234",
  "hostname": "dymo",
  "ip": "192.0.2.10",
  "ssid": "ExampleWifi",
  "rssi": -58,
  "mac": "00:00:5e:00:53:01",
  "ntp": { "configured": "", "inUse": "pool.ntp.org", "lastSyncAgoS": 120 },
  "lastMedia": {
    "label": "paper-28x89",
    "tape": { "media": "tape-12", "tapeType": 0 },
    "latest": "tape"
  }
}
```

`ntp` shape [Default]: `configured` is the stored field ("" = automatic), `inUse` the server picked (`null` while SNTP isn't running), `lastSyncAgoS` `null` if never synced. `ip`, `ssid` and `rssi` are `null` while the station isn't connected [Default]. `lastMedia` fields are absent when nothing was recorded (`{}` before the first print).

- `PUT /api/device/hostname` `{ "hostname": "…" }`: validated as a DNS label (`a–z 0–9 -`, at most 63 characters, no leading or trailing `-`), else `invalid-hostname`. mDNS re-announces without a reboot; the panel shows the new `http://<name>.local` link. The open page keeps working on the old name or the IP until reload.
- `PUT /api/device/ntp-server` `{ "ntpServer": "…" }` [Default path]: a hostname (dot-separated DNS labels, letters in either case, at most 253 characters) or a dotted-quad IPv4 address, or "" for automatic; else `invalid-ntp-server` [Default]. An all-numeric name must be a whole IPv4 address. A body without a string `ntpServer` is `bad-request`. Saved to NVS and SNTP restarted without a reboot; not locked while busy.
- `POST /api/device/forget-wifi` → `202`, then clears the credentials and reboots into Setup mode (same as the BOOT-button Wi-Fi reset).

### Calibration

- `GET /api/calibration` → `{ "<slug>": { "across": <dots>, "along": <dots> } }` for every calibrated Media.
- `PUT /api/calibration/<slug>` `{ "across": …, "along": … }` sets one Media; 0/0 resets it.
- The ESP32 doesn't know the catalogue. It accepts any well-formed slug and takes the printer from its prefix (`tape-` → 180 dpi, `paper-` → 300 dpi) [Default]; another prefix is `unknown-media`. It checks the ±3.0 mm range converted to dots for that printer (±21 dots tape, ±35 dots paper) → `out-of-range`. A non-zero `along` on a `tape-` slug is `out-of-range` [Default].

### Diagnostics and logs

- `GET /api/diagnostics` → `{ resetReason, uptimeMs, bootId, verbose, jobs: [ { id, printer, media, copies, copiesSent, state, error, uptimeMs } ] }` (last 20, oldest first; a job's `uptimeMs` is when it ended [Default]).
- `resetReason`: the firmware maps `esp_reset_reason()` to a fixed list and never sends the raw `ESP_RST_*` name. The list is `power-on`, `software`, `panic`, `task-watchdog` and `brownout` (#35), plus `unknown`, `external`, `interrupt-watchdog`, `watchdog`, `deep-sleep`, `sdio`, `usb`, `jtag`, `efuse`, `power-glitch` and `cpu-lockup` for the rest of ESP-IDF's reasons [Default]. Any reason added by a later IDF maps to `unknown` until it gets a name.
- `GET /api/logs?after=<seq>` → `{ bootId, next, dropped, entries: [ { seq, uptimeMs, level, tag, msg } ] }`. Only lines after `seq`. A missing `after` is 0; one that isn't plain digits is `bad-request`. `next` is the newest line's `seq` (0 before the first), the `after` for the next read. `dropped` is how many lines after `after` were lost before they were read, 0 if none [Default: a count]. Member order is not significant (the firmware writes `next` and `dropped` after the entries, from the same read). `level` is `error`, `warn`, `info`, `debug` or `verbose` [Default], the `ESP_LOG` levels E/W/I/D/V.
- `PUT /api/diagnostics/verbose` `{ "verbose": true }`; a body without a boolean `verbose` is `bad-request`. Not locked while busy.
- `GET /api/print/last.bin`: the DYMO byte stream for **one copy** of the last job (`ESC @` … rows … form feed/cut, offsets applied), rebuilt by the same encoder from the rows still kept. `Content-Disposition` gives a file name like `job-b7f2-12-tape-12.bin`. `409 busy` while busy, `404 no-job` if nothing printed this boot.

### OTA

- `POST /api/ota/upload`: raw body, so `curl --data-binary @firmware.bin` works. The browser shows its own XHR upload percentage.
- `POST /api/ota/check`: check now; reply with the `update` object, or an error code on failure.
- `POST /api/ota/install`: pull `firmware.bin` from the latest release via `esp_https_ota`; progress via `ota` in the status poll. It replies `202 {}` once the download task starts; a later failure shows as `ota.error`. With no release known from a check it is `bad-request` [Default].
- Upload checks, in order [Default]: `busy`; a body larger than the passive app slot is `too-large` (unread); then the app descriptor (`ota-wrong-image`); an upload that breaks off is `bad-request`.
- `POST /api/ota/ack` [Default]: clears `lastUpdate` after the UI showed the outcome.

### Error codes

| Code | HTTP [Default] | Meaning |
|---|---|---|
| `busy` | 409 | a job or update is running |
| `bad-request` [Default] | 400 | missing or malformed parameter |
| `bad-geometry` | 400 | rows × width ≠ body, or wider than the head |
| `too-large` | 413 | body above the largest legal job |
| `printer-disconnected` | 503 | the 450 Duo is not attached |
| `no-cassette` | (job error) | tape job could not start |
| `paper-out` | (job error) | label feed failed |
| `invalid-hostname` | 400 | not a DNS label |
| `invalid-ntp-server` [Default] | 400 | not a hostname or IP |
| `unknown-media` | 400 | slug not `tape-…` or `paper-…` |
| `out-of-range` | 400 | offset beyond ±3.0 mm |
| `no-job` | 404 | nothing printed this boot |
| `ota-wrong-image` | 400 | wrong project or chip in the app descriptor |
| `ota-no-internet` | 502 | GitHub not reachable |
| `ota-download-failed` | 502 | download broke off |
| `ota-verify-failed` | 400 | checksum or SHA-256 mismatch |

## 13. Firmware behaviour

Source: #11, #13, #14, #16, #19, #27.

### Classes (C++, one class per file)

Each concern gets a class behind seams, so tests drive them without hardware:

- **`UsbTransport`** interface, with a thin real adapter over `usb_host` and a FakePrinter for tests.
- **Printer session:** attach, endpoints from the descriptor, the always-pending IN transfer, `CLEAR_FEATURE(ENDPOINT_HALT)` at attach.
- **Status poller:** `ESC A` on one printer about every 1 s, at most one unanswered (asked again after 15 s), the 5 s switch rule, staying on a job's printer.
- **Job queue / runner:** one job for both printers combined, the states above, copy loop with stop flag, settle window, waiting-for-media.
- **DYMO encoder:** `ESC @`, `ESC D` (bytes per row), `ESC L` / `ESC C`, the row prefix, Calibration offset shifts, form feed and cut.
- **HTTP request parsing and validation**, **status JSON building**: pure classes. `esp_http_server` handlers are thin glue.
- An injected **`Clock`**, with each class exposing a `tick()` or step method. FreeRTOS task loops are thin shells.

### Print job flow

1. Validate and accept the upload into PSRAM; reply `202`.
2. Read the job's printer status. Tape with no cassette → `waiting-for-media` (nothing sent; status keeps being read; the cassette going in starts the job).
3. Read the Calibration offset for `media`.
4. For each copy: send `ESC @`, the header, the shifted rows, form feed and cut. Each tape copy is cut [Default: DYMO's "cut after each label"]. Check the stop flag between copies; update `copiesSent`.
5. Label: wait the settle window. Paper-out (`ESC A` `a1` or port status `38`) → `failed` / `paper-out`; otherwise `done`.
6. Printer gone mid-job → `failed` / `printer-disconnected`.
7. Record the Job history entry, and Last printed Media if at least one copy was sent. Keep the rows for `last.bin` until the next job.

### Device log

- Every `ESP_LOG*` line is captured via `esp_log_set_vprintf` and still passed on to UART (so `scripts/monitor` works). Captured at Info and above; Verbose logging switches to Debug until reboot. The Wi-Fi stack's own tags (`wifi`, `wifi_init`, `wpa`, `net80211`, `pp`) stay at Info under Verbose logging [Default].
- A ring buffer in **PSRAM, about 64 KB** (about 1,000 lines), oldest dropped first. Entries store `uptimeMs` only.
- Device log and Job history are **lost on reboot**: no boot counter, no flash writes.
- **Never logged:** the Wi-Fi password and full request bodies. A firmware unit test checks the password stays out. SSID, hostname, IP and MAC may be logged. Label text never reaches the ESP32.

## 14. Network: Wi-Fi, Setup mode, hostname

Source: *Wi-Fi, hostname and access control* (#12), *Wi-Fi provisioning options on ESP-IDF* (#4), refined by #15.

- **Provisioning:** a SoftAP captive portal only (DNS catch-all plus a form on `esp_http_server`, after IDF's `captive_portal` example). No BLE, no credentials in the image. Credentials persist in NVS.
- **Setup mode:** an **open** AP `DYMO-Setup-XXXX` (XXXX = last MAC bytes), entered **only** on first start (no stored credentials) or after a Wi-Fi reset. It shuts down once the station connects, after a short grace so the phone can read the success page: 10 s after that page was shown, or 60 s after the join if nobody fetches it [Default].
  - Portal pages: `GET /` (form), `POST /connect`, `POST /rescan`, `GET /result` (refreshes while joining); any other GET redirects to `http://192.168.4.1/`. DHCP option 114 also points at it [Default].
  - A join is tried 4 times before the result page says it failed and links back to the form. Credentials are saved only once a join got an IP [Default].
  - The device scans **once before starting the AP** (avoids the AP+STA channel hop). The form lists SSIDs, deduplicated and strongest first, with signal bars and 🔒 for secured networks; tapping one fills the SSID.
  - "Other network…" for a hidden SSID. "Rescan" scans again while the AP is up, warning that the connection may drop for a moment.
  - An optional hostname field (same validation as the API).
  - The success page shows both `http://<hostname>.local` and the leased IP.
- **Wi-Fi loss:** retry the stored network indefinitely with back-off: 1 s, doubling up to 1 min, reset by each connection [Default]. **Never** fall back to Setup mode on its own. If the router password changes, a Wi-Fi reset is the way back.
- **Wi-Fi reset:** hold BOOT (GPIO0, read as an input after boot) for 5 s → clear credentials and reboot into Setup mode. The hold must start after power-up (holding at reset enters download mode). Forget Wi-Fi in Settings does the same.
- **Hostname:** `dymo.local` by default via mDNS; the mdns component handles the STA and AP netifs.
- **IP:** DHCP only, no static IP.
- **Access control:** none on the LAN in v1.

## 15. Device clock

Source: *Device clock: NTP with configurable server and browser-time fallback* (#30).

- Every device timestamp is **`uptimeMs`**. One **per-boot offset** (wall time − uptime) is unknown until a time source sets it. Logs and status turn uptime into wall time when read, so entries written before the first sync get real times retroactively.
- **UTC only**; the browser formats every time with `Intl` in its own zone and locale.
- **NTP:** `esp_netif_sntp`, server picked in order: the Settings → Device field; else DHCP option 42 (`CONFIG_LWIP_DHCP_GET_NTP_SRV`); else `pool.ntp.org`. IDF's default hourly resync with smooth adjustment.
- **Browser fallback:** each status poll carries `now=<epoch ms>`. Until NTP syncs in this boot, each browser value sets the offset (in arrival order). After the first NTP sync, browser time is ignored for the rest of the boot. If NTP never syncs, the browser keeps the clock current.
- **No source yet:** `time: null`, `timeSource: "none"`, and the UI shows times relative to now ("3 min ago").
- The daily OTA check runs every 24 h of uptime.

## 16. Updates (OTA)

Source: *OTA update flow and release pipeline* (#18), *OTA updates and GitHub release builds for ESP-IDF* (#5).

### Image and partitions

The SPA is embedded in the app image (one `.bin`; app rollback covers the UI). Partition table, **frozen at v1** (OTA can't change it):

```csv
# Name,    Type, SubType,  Offset,   Size
nvs,       data, nvs,      0x9000,   0x10000
otadata,   data, ota,      0x19000,  0x2000
phy_init,  data, phy,      0x1b000,  0x1000
ota_0,     app,  ota_0,    0x20000,  0x400000
ota_1,     app,  ota_1,    0x420000, 0x400000
coredump,  data, coredump, 0x820000, 0x10000
storage,   data, littlefs, 0x830000, 0x7D0000
```

- NVS is 64 KB for headroom. `storage` is reserved and unused in v1 (saved labels later). `coredump` is reserved; core dumps are not used in v1.
- The first build slice confirms the offsets with `idf.py partition-table`.

### Update check

- The repo is hard-coded once, in `CONFIG_DYMO_UPDATE_REPO` in `firmware/sdkconfig.defaults`.
- The ESP32 checks `api.github.com/repos/<repo>/releases/latest` (unauthenticated) once after boot, every 24 h and on Check now, and caches the result.
- **404 = no published release** (private repo, or none yet): no error, no badge, Install hidden, upload still works.
- Other failures (DNS, TLS, 5xx) surface as error codes only on Check now. The daily check stays silent.
- "Newer" compares only the numeric `<count>` of the version.
- When `available`, a dot appears on the gear and on Updates. **It never auto-installs.**
- TLS: the certificate bundle (GitHub redirects to a host with a different CA chain), `esp_http_client` buffers of about 4 KB.

### Updates section

- Current Version.
- Latest release version, linking to its GitHub release page (notes aren't rendered on the device).
- **Install** (pull from GitHub), shown only when the latest release is newer.
- **Upload firmware file** (`.bin`), any version. A downgrade or same-version upload needs a confirmation dialog.
- "Checked x ago" (from uptime) and **Check now**.
- Install and Upload are disabled while `busy`. A running update sets `busy` itself, so Print greys out everywhere. A waiting tape job blocks an update.

### Flow

- Upload (`esp_ota_*` fed by `httpd_req_recv`) and GitHub pull (`esp_https_ota`) share one verify, reboot and self-test path.
- The app descriptor at the start of the image is checked **before any flash write**: a mismatched project name or chip → `ota-wrong-image` (catches `full-flash.bin` or another project's binary). `esp_ota_end()` then verifies checksum and SHA-256.
- Any failure before `esp_ota_set_boot_partition` leaves the running app untouched.
- A modal "Updating, don't power off" overlay stays up through the reboot. Failed polls show "Restarting…" for up to 90 s, then normal offline handling.

### Rollback

- `CONFIG_BOOTLOADER_APP_ROLLBACK_ENABLE` on; no anti-rollback eFuses.
- Self-test before `esp_ota_mark_app_valid_cancel_rollback()`: `httpd` running, the USB host stack installed (no printer needed), and a station IP **within 60 s**. Any failure → `esp_ota_mark_app_invalid_rollback_and_reboot()`.
- Before restarting, the ESP32 stores the target version in NVS. On boot it compares it with the running version and reports `lastUpdate` (`ok` or `rolled-back`) until the UI acknowledges it. The UI shows "Updated to 150" or "Update to 150 failed and was rolled back to 142".

### First install

README (release file) and docs/development.md (clone): `scripts/flash` from a clone, or `esptool.py --chip esp32s3 write_flash 0x0 full-flash.bin`.

## 17. Repo, stack and build

Source: *Repo layout and web stack* (#13), *Local build and deploy script* (#17).

### Layout

```
firmware/            ESP-IDF project: main/ + components (printer/, http/, wifi/, …), host tests beside each
web/                 Preact app: src/ (incl. src/i18n/), tests, the fake ESP32 API
scripts/             one bash script per verb
docs/                this spec, research, the manual smoke checklist
.github/workflows/   ci, release
```

No shared data folder: the catalogue lives only in `web/`.

### Firmware

- **ESP-IDF v6.1.1**, pinned everywhere (CI container `espressif/idf:v6.1.1`, documented local install). Managed components (e.g. `espressif/usb`) pinned in a committed `dependencies.lock`.
- C++ (gnu++2b), one class per file. IDF APIs stay C and are mocked with CMock.
- The console is on **UART0**: the native USB port is the USB host for the printer, so flash and monitor use the board's UART-bridge port.

### Web

- Strict TypeScript, `tsc --noEmit` in CI.
- **Preact + `@preact/signals`**.
- The label model, FitModel (label-level layout and per-Element fit), Template catalogue, Undo history, renderer, rasterizer and row packing are plain TS modules, independent of the UI layer.
- QR codes: `uqr` (MIT, about 3.8 KB gzip) behind the symbology seam ([QR code](#qr-code)). It fits the flash budget easily: the build was 42.8 KiB of the 150 KiB when it was measured (#90).
- Vite + Vitest, npm with a committed lockfile, Node LTS pinned in `.nvmrc`.

### Packaging and flash budget

- `npm run build` writes hashed files to `web/dist/` and generates the firmware asset table (`assets.cpp`: path, MIME type, `Content-Encoding`, ETag, bytes). Text assets are gzipped; WOFF2 is stored as-is. Generated files are git-ignored.
- The firmware serves `/` and `/assets/*` from the table. Hashed files get long-lived cache headers; `index.html` is revalidated by ETag.
- The firmware CMake build only consumes the pre-built output and never runs npm.
- **CI fails** above **150 KB gzip** of JS + CSS + HTML, or above **512 KB** of all embedded web assets (fonts and licences included).

### Scripts

Plain bash, `set -euo pipefail`, nothing extra to install on macOS or Linux (Windows via WSL). No Makefile, dispatcher or root `package.json`.

| Script | Does |
|---|---|
| `scripts/build` | `build-web`, then `build-firmware` |
| `scripts/build-web` | `npm run build` → `web/dist/` + `assets.cpp` |
| `scripts/build-firmware` | `idf.py build` for `esp32s3`, consuming the asset table, plus the merged `full-flash.bin` (`idf.py merge-bin`) |
| `scripts/flash [--erase] [--port P] [--monitor] [--no-build]` | build, then `idf.py flash` over USB (keeps NVS; `--erase` wipes the chip) |
| `scripts/monitor [--port P]` | `idf.py monitor` with backtrace decoding |
| `scripts/deploy [--host H] [--no-build]` | build, then OTA upload over the LAN, then verify the version |
| `scripts/release-assets v<count>` [Default] | for the `release` workflow: checks the tag against the Version, refuses `-dirty`, collects the release assets and `SHA256SUMS` |
| `scripts/test [web\|browser\|e2e\|firmware\|all]` | test suites, default `all` |
| `scripts/dev [--device H]` | Vite dev server with the fake ESP32 API, or proxying `/api/*` to a real device |
| `scripts/version` | prints `<count>-g<shorthash>[-dirty]` |
| `scripts/subset-fonts` | maintenance only (needs `uv`): regenerates the font subsets and `OFL.txt` files; the build never runs it |

- **Native IDF** for build, flash and monitor; **containers only for tests** (`browser` and `e2e` in the pinned Playwright container, `firmware` in `espressif/idf:v6.1.1`; `web` runs natively).
- **Port:** `--port` wins; otherwise the script picks the port if exactly one `/dev/cu.usbserial*`, `/dev/cu.wchusbserial*` or `/dev/ttyUSB*` exists, else fails and lists the candidates.
- `flash` and `deploy` always run `scripts/build` first; `--no-build` skips it.
- `deploy` uploads with `curl` to `POST /api/ota/upload` (host default `dymo.local`), refuses while `busy`, waits for the reboot, and polls status until the reported version equals the built one. Anything else fails the script. Only a new boot counts (its `bootId` from `GET /api/diagnostics` differs from the one before the upload), and only once `lastUpdate.result` is `ok`, which the device reports after the self-test passed [Default].
- **Version:** `<count>` = `git rev-list --count HEAD`, e.g. `142-gabc1234-dirty`. The same string goes into `PROJECT_VER` and the web build constant.
- **Prerequisites:** each script checks only what it needs and fails with a one-line fix hint (Node per `.nvmrc`, `IDF_PATH` and `idf.py --version` = v6.1.1, Docker, `curl`, a serial port). [docs/development.md](development.md) lists them and the verb table.

### Dependency updates

**Renovate**, not Dependabot. A regex rule bundles the IDF version (container tag and documented local version) into one PR, never auto-merged. npm, actions and the Playwright container are updated too, npm minor and patch grouped weekly. `espressif/usb` is bumped by hand (`idf.py update-dependencies`) with each IDF bump.

## 18. CI and releases

Source: #17, #18.

- **CI has no build logic of its own**: every job calls the scripts. Checkout with `fetch-depth: 0` (a shallow clone would count 1). This replaces `esp-idf-ci-action`.
- **`ci` workflow** on every PR (docs-only PRs skip it): `scripts/build-web` (Node runner), `scripts/build-firmware` (in `espressif/idf:v6.1.1`, with `web/dist/` and the asset table as a job artifact), every `scripts/test <suite>`, the flash-budget check.
- **`release` workflow** on every push to main that changes more than docs (`**.md`, `LICENSE`, `docs/images/**`): the same jobs, then `gh release create v<count> --target <sha> --generate-notes` (`contents: write`), which makes the tag. One release at a time, in push order. Published directly; no drafts, prereleases or channels.
- **Tag rule:** a release is tag `v<count>`, with `<count>` from `scripts/version` at the tagged commit (tag `v142` → version `142-gabc1234`). The workflow fails if they differ or the build is `-dirty`.
- Releasing is automatic: every merge that ships code is a release. The manual hardware smoke checklist is run in the PR of a change that touches the device, before it is merged.

| Asset | Use |
|---|---|
| `firmware.bin` | App image for OTA (upload or GitHub pull) |
| `full-flash.bin` | Merged image at 0x0 (bootloader, partition table, otadata, app), first install or recovery |
| `SHA256SUMS` | Checksums of both images |

Images are **unsigned**.

## 19. Test strategy

Source: *Test strategy for web app and firmware* (#14), *How to test-drive ESP-IDF firmware and a browser rasterizer* (#3). TDD for everything: a failing test first.

### Firmware (ESP-IDF `linux` target, Unity + CMock)

- **FakePrinter** behind `UsbTransport`: records OUT bytes, answers `ESC A` with scripted states (ready, no-cassette, paper-out, unplugged), following the driver spike. Only the real adapter is tested against esp-usb's CMock `usb_host_full_mock`.
- **Injected `Clock`**, `tick()` methods; tests never sleep. Covers the 1 s poll, the 5 s switch, the settle window.
- **Encoder:** hand-written byte arrays per command and one tiny whole job. Then **approval goldens**: the exact bytes of the first tape job and the first label job that print correctly on real hardware are frozen as fixtures (dummy text only), captured via `GET /api/print/last.bin`. Any change fails until reviewed and re-approved.
- **HTTP:** pure parsing, validation and status-JSON classes with unit tests; a few smoke tests against the simulated `esp_http_server` (one print, one status, one `409`).
- Password-never-logged test.

### Web (Vitest)

- **Node:** FitModel, catalogue entries and dot derivation, row packing (exact bytes), `t()` and plurals, Draft parsing.
- **Rasterizer goldens** in Vitest Browser Mode (Playwright/Chromium): the 1-bit output of `rasterize(render(design))` stored as PBM and compared **exactly**. Fonts bundled, browser pinned in the Playwright container. Goldens are regenerated only through a manually triggered CI workflow. Every text golden is also rendered through v1 Draft → migration and must stay byte-identical; Element goldens (QR code, Line, inverted Text, one Template) are added on purpose through that workflow ([Draft](#draft-browser-setting)).
- **QR codes:** every encoded matrix in the tests is decoded again (e.g. with jsQR) to prove it scans in software.
- **UI behaviour:** component tests in Browser Mode with Testing Library, API faked at `fetch`.
- **End-to-end:** as few Playwright flows as possible against the fake ESP32 API: the core path (pick Media, type, print), applying a Template and filling it in, waiting-for-media with cancel, and device offline. Viewports: iPad landscape, iPad portrait, laptop, and phone portrait and landscape [Default: phone added now that #23 is decided].
- **Fake ESP32 API:** one TS fake under `web/` with scriptable printer states (ready, no-cassette, paper-out, busy, offline). It serves the e2e tests and runs as a Vite dev-server plugin. It has its own small tests against this API section.

### Across the boundary

- **Contract fixture:** a web test packs the rows for a known Design and writes a `.bin` plus its query string into the firmware host-test fixtures. A firmware test feeds them through the parser and the encoder. CI fails if the committed fixture is stale.

### Hardware

- No automated hardware-in-the-loop and no self-hosted runner.
- A **manual smoke checklist** in `docs/` ([hardware-smoke-checklist.md](hardware-smoke-checklist.md)), run on the real ESP32 and 450 Duo before merging a change that touches the device, and ticked off in its PR: tape print, label print, copies, no-cassette wait then insert, paper-out, unplug, OTA, and "download last job; bytes match the approved golden" once goldens exist.

### CI

Every PR runs `tsc --noEmit`, Vitest in Node, Browser Mode with goldens, the e2e tests, firmware host tests, the real `esp32s3` build and the flash-budget check. No coverage threshold. Locally, `scripts/test` uses the same containers.

## Placeholders confirmed by the first hardware slice

Values the spec uses now; the first hardware build slice measures them alongside the approval goldens and the smoke checklist. They don't block slicing. The measuring steps are in the [manual smoke checklist](hardware-smoke-checklist.md#first-hardware-slice-goldens-and-placeholders).

| Placeholder | Value now | How it's confirmed | Status |
|---|---|---|---|
| Label bit order and mirror direction | a constant per printer in the encoder (`AsSent` for both) | an asymmetric `F` marker now; the "F↑ +" Test pattern once calibration ships | **confirmed:** `F` printed as previewed on 12 mm tape and in the top-left corner of a 51 × 89 mm card, so `AsSent` for both |
| Label settle window | **2 s** | record label `ESC A` during a print and how long paper-out takes to appear | **confirmed:** paper-out 740 ms after the job started (no cards loaded), plus at least 1 s headroom |
| Tape end padding | **7.9 mm** each end | measure a printed "Test Test Test" on 12 mm tape (DYMO shows 6.87 cm); compare with the printer's leader (NormalLeader 75 / MinLeader 61 lines) | **confirmed:** the 66.0 mm tape sent with 6.6 mm came out 66 mm long, but shifted 7.1 mm towards the end (16.5 / 2.5 mm blanks for 9.3 / 9.5 mm sent). The encoder now moves the content back (`DymoEncoder::kTapeLeadShiftRows`), and 7.9 mm makes each blank the 10.6 mm leader: 68.6 mm in all |
| Partition offsets | as in the table | `idf.py partition-table` | **confirmed:** `gen_esp32part.py --flash-size 16MB` verifies the table; `storage` ends at exactly 16 MB |

The approval goldens were captured with `GET /api/print/last.bin` once those constants printed correctly (#43): `approved-tape-12.bin` and `approved-paper-51x89.bin`, from rows rendered in the pinned container, since a desktop browser antialiases text differently.

## Defaults set by this spec

No ticket settled these, but each follows from a decision that was made. They are set here so the spec has no gaps; change any of them in review.

| Default | Why |
|---|---|
| New Design: Arimo, 12 pt, no B/I/U, Centre, Middle, Fit, Auto length | Mirrors DYMO's Arial 12 pt default; Fit is what DYMO's tape tests used |
| Draft also keeps the tape length setting (Auto/Fixed and value) | #10 keeps the length setting across Media switches, so it belongs to the Design, not the Media |
| Copies 1–99 | No ticket set a range; a bound is needed for validation |
| Job state `cancelled` | #19 adds cancel and #32 refers to cancelled jobs, but #11's state list predates it |
| Cancel with no job returns `200` | Idempotent; avoids a race between two devices cancelling |
| Status poller stays on the job's printer while a job waits or runs | The job runner must see the cassette go in or paper-out regardless of other devices' requests |
| `time` as epoch ms | Matches `now=<epoch ms>` in the request |
| `PUT /api/device/ntp-server`, `ntp` object in `GET /api/device`, `invalid-ntp-server` | #30 puts the field in NVS "via `/api/device`" and shows the server in use and last sync, without naming the call |
| `POST /api/ota/ack` | #18 keeps `lastUpdate` "until the UI acknowledges it" without naming the call |
| `too-large` above 368,640 bytes | The largest legal job (325.12 cm tape); every paper job is smaller |
| `bad-request` code | For missing or malformed parameters, which no listed code covers |
| What `bad-request` covers on print: geometry parameters first, strict digits, the other printer's parameter, repeats, the `media` slug rule | The checks need a fixed reading of "missing or unknown"; the slug rule matches the calibration prefix rule and keeps junk out of NVS and the `last.bin` name |
| Status: unknown `printer` or malformed `now` is `bad-request`, other parameters ignored | Only `printer` is required; cache-busting parameters stay harmless |
| Device: `ip`, `ssid`, `rssi` and `ntp.inUse` are `null` while unknown | The device can answer before the station or SNTP is up |
| HTTP status per error code | #11 fixed the codes, not the statuses; `409` for `busy` is from #11 |
| Raster bit layout: row 0 first fed, bit 7 leftmost, 1 = black | Needed for the contract fixture; the encoder's per-printer constant corrects orientation |
| Calibration printer from the slug prefix; non-zero tape `along` is `out-of-range` | #16 has the ESP32 check the range per printer without knowing the catalogue |
| Each tape copy is cut | DYMO's default "Etikett nach Druck abtrennen"; no cut-mark setting in v1 |
| `ota.error` in the status poll | Install runs on its own task after `202`, so its failure needs a place the polling UI can read |
| Install with no known release is `bad-request`; an upload that breaks off is `bad-request`; an upload above the slot is `too-large` | No listed code fits; the codes say what was wrong with the request |
| `lastUpdate` is held back until the self-test passed, and compares the boot slot rather than the Version; `rolled-back` only when the bootloader dropped the target slot, else the record is stale (a USB flash) and dropped | A new app may still roll back within 60 s; a same-Version upload must still read `rolled-back` when it was |
| `scripts/deploy` waits for `lastUpdate.result` `ok` on a new boot | A Version match on the unconfirmed image could still roll back |
| Upload and Install answer `busy` while the running app awaits its self-test | esp_ota refuses to begin an update then |
| A failed daily check is tried again after 1 h | A DNS hiccup or GitHub's rate limit shouldn't hide an update for a day |
| After restarting into another Version, an open page reloads | The page is the old firmware's embedded web app |
| `scripts/release-assets` | CI has no build logic of its own, so the tag check and the asset list live in a script |
| Hostname and NTP server survive Forget Wi-Fi | Like calibration and Last printed Media (#16, #32); Forget Wi-Fi only clears credentials |
| Credentials in their own NVS namespace (`wifi`), the Wi-Fi driver on RAM storage | Forget Wi-Fi and the Wi-Fi reset clear exactly the credentials, and a failed Setup join stores nothing |
| Setup AP grace (10 s after the success page, 60 s unseen), 4 join tries, back-off 1 s doubling to 1 min | #12 says the AP shuts down once the station connects, but the phone on it must still see the success page |
| `PUT /api/device/hostname` with a missing or non-string `hostname`, or no JSON object, is `bad-request` | Only a string that is no DNS label is `invalid-hostname` |
| localStorage failures fall back to defaults | Private windows and blocked storage must not break the page |
| Phone viewports in e2e | #14 deferred them until #23, which is now decided |
| `resetReason` names beyond the five #35 lists, unknown reasons as `unknown` | #35 names five and ends with "…"; the rest follow ESP-IDF's `ESP_RST_*` list so the UI can translate every value |
| Log `level` values `error`/`warn`/`info`/`debug`/`verbose` | #35 puts `level` under the kebab-case rule without listing values; these are the `ESP_LOG` levels |

Element designer defaults, set while assembling the spec (*Assemble the Element designer spec update*, #97):

| Default | Why |
|---|---|
| Every QR code fills its box with rounded, possibly uneven modules; warn under 4 dots, block under 3 | #92 drew whole-dot QRs, #104 fill-the-box Fields; #99 showed uneven modules scan and 2 dots don't. One rule for every QR is simpler |
| Shrink to fit floor (`minSize`) only on Template Fields that set it | #104's 5.5 pt floor must not change legacy Shrink to fit prints |
| Phone: no Templates and no Add for Line or QR; sheets act on the selected or only Text / Image | #108 keeps the phone on single-Text sheets, which overrides #103's phone row; the row moves to #108 |
| The mm layouts of *Address*, *Logo + address*, *Return address*, *Shipping label*, *Lever arch spine* and *Business card* | #95 gave only a rough arrangement; derived from the PPD printable areas and the authoring rules |
| Add Image opens the file picker first; cancel adds nothing | #92 sizes a new Image by its picture, so the picture must come first |
| A run of typing in one Text is one Undo step | #94 merged runs of nudges; typing needs the same or Undo is useless |
| Handles get a 44 px hit area on a coarse pointer | #108 promises a finger "larger targets" without a size; 44 px matches the phone sheets |
| Tab order of single-line Fields = list order | No ticket set one; Templates are authored in reading order |
| On tape a new Image is band height at its aspect ratio | #92 says new tape Elements fill the band's height |
| Line thickness steps of 0.1 mm | #107's Thinner / Thicker controls |

## Suggested build slices

A possible order for build issues; each slice is test-first and ends in something runnable.

### Element designer

From *Map: Element designer with Templates* (#89). In every slice the 15 text goldens, the Test patterns and the contract fixture stay byte-identical; new goldens are added only on purpose through the `goldens` workflow.

1. **Catalogue fix and wording:** "Ordnerrücken" for `paper-59x190`. The wording conventions are already in [Languages](#wording-conventions).
2. **Element model and Draft v2:** Elements `{id, kind, box, locked, field}`, Draft v2 with per-Element validation, v1 migration, rendering through a list of Elements with the frame-following `box: null` Text. The golden test runs every text case through v1 Draft → migration. No visible change.
3. **Label-level layout:** Printable area, inset guide, overlap and knock-out, Line, inverted Text, warning chips with amber outlines, "Nothing to print". New goldens for a Line and inverted Text.
4. **Selection and placement on the Workbench:** select, drag, handles, snapping, nudges, readout in the status bar, Undo/Redo, Locked and the padlock, the toolbar row (variant A) with Add Text and Line and the arrange group.
5. **Images as Elements:** several Images, empty slots, Add Image centred on top, Choose / Replace / Remove picture; the docked Image, its controls and "Image is clipped" retired, including in the phone's Image sheet. Text + Image prints change here, as accepted.
6. **QR code:** `uqr` behind the symbology seam, fill-the-box sizing, the 4-dot warning and 3-dot block, Data field and QR settings pop-over, paper only. A QR golden.
7. **Tape:** auto width with the push, Auto length from the Elements' extent, appending new Elements.
8. **Template mechanism:** the Template catalogue, Fields with Hint, Example, prefill, single-line and the Shrink floor, the overlays and hint chip, the picker flyout and badge, the Apply, Switch-Media and reload dialogs, and *Filament spools (2 per label)*. A Template golden.
9. ***Address***, ***Logo + address*** and ***Return address***.
10. ***Shipping label***.
11. ***Lever arch spine*** and ***Business card***.

Not in these slices: precision touch and the phone's Template row and Element sheets (*Touch UX for the Element designer on iPad and phone*, #108).

### v1 (built)

1. **Skeleton:** repo layout, `scripts/` (version, build-web, build-firmware, test), `ci` workflow, Renovate, flash budget check, an empty Preact app served from the embedded asset table.
2. **Media catalogue and FitModel:** catalogue module with tests, FitModel rules, fonts subset and bundled.
3. **Renderer and rasterizer:** `render(design)` → 1-bit rows, PBM goldens, row packing, contract fixture writer.
4. **Workbench UI against the fake API:** media picker, toolbar, canvas with rulers, status bar, footer, fit chips, i18n with `en`/`de`, Draft, the fake ESP32 API and `scripts/dev`.
5. **Firmware printer core:** `UsbTransport`, FakePrinter, printer session, status poller, encoder byte tests, job runner with copies, cancel, waiting-for-media and settle window.
6. **Firmware HTTP:** print, cancel, status, device; contract fixture consumed; smoke tests on the linux target.
7. **First hardware slice:** real USB adapter, first real tape and label prints, approval goldens, the placeholders above, the manual smoke checklist.
8. **Wi-Fi and Setup mode:** captive portal with scan list, BOOT-button Wi-Fi reset, mDNS, hostname, Forget Wi-Fi.
9. **Print feedback UI:** blockers, waiting dialog, progress, cancel, failure banner with Retry, success, Last printed Media on load.
10. **Calibration:** NVS offsets, encoder shifts, Test patterns, the Settings section.
11. **Device clock and Diagnostics:** SNTP and browser fallback, log ring buffer, Job history, `last.bin`, the Diagnostics view.
12. **OTA and releases:** partition table, upload and GitHub install, self-test and rollback, Updates section, `scripts/deploy`, `scripts/flash`, `release` workflow.
13. **Phone layout:** Canvas + sheets, phone e2e viewports.

## Sources

Decision tickets of the map (closed issues in this repository's tracker):

- *Which open fonts to bundle* (#2)
- *How to test-drive ESP-IDF firmware and a browser rasterizer* (#3)
- *Wi-Fi provisioning options on ESP-IDF* (#4)
- *OTA updates and GitHub release builds for ESP-IDF* (#5)
- *Screenshot checklist for later DYMO Label features* (#6)
- *Native ESP-IDF driver spike on the real printer* (#7)
- *How the media catalogue is defined and extended* (#8)
- *Editor screen layout for iPad and laptop* (#9)
- *Text fit and tape auto-length rules* (#10)
- *Browser to ESP32 API contract* (#11)
- *Wi-Fi, hostname and access control* (#12)
- *Repo layout and web stack* (#13)
- *Test strategy for web app and firmware* (#14)
- *Settings menu contents and language-file format* (#15)
- *Calibrating and storing per-media alignment offsets* (#16)
- *Local build and deploy script* (#17)
- *OTA update flow and release pipeline* (#18)
- *Print feedback and failure handling* (#19)
- *Workbench layout on a phone* (#23)
- *Device logs and diagnostics in the browser* (#27)
- *Device clock: NTP with configurable server and browser-time fallback* (#30)
- *Remembering last-used Media and Tape type* (#32)
- *API code spelling: kebab-case or snake_case* (#35)

Decision tickets of *Map: Element designer with Templates* (#89):

- *QR encoder for a 150 KB budget* (#90)
- *Smallest scannable QR on the 450 Duo* (#91)
- *Element model* (#92)
- *Label layout with Elements* (#93)
- *Placing Elements by mouse and touch* (#94)
- *Templates: catalogue, picker, hints and placeholders* (#95)
- *Draft v2 and legacy Designs* (#96)
- *Assemble the Element designer spec update* (#97)
- *Test-print QR sizes on the real printer* (#99)
- *Template picker* (#103)
- *Filament spool half layout* (#104)
- *Workbench toolbar and Element properties* (#107)
- *Wording of the Element designer (en + de)* (#109)

Prototypes and research notes live on throwaway branches linked from those tickets (`prototype/*`, `research/*`, `task/qr-test-print`); they are never merged.

