# Capture pass 2 — printer attached (2026-11-26)

DYMO Label 8.7.4, German UI. LabelWriter 450 DUO connected over USB: Tape half = USB002 with a **12 mm cassette**,
Label half = USB001 with a ~51 mm roll. The Drucken tooltip read **"Bereit"** (pass 1 said "Offline").
Screenshots `p2-*.png` live in this folder. `.txt` files are UI-Automation dumps of popups and dialogs.

**Prints made: 2 jobs, both on 12 mm tape.**
1. Job 2, 13:24:42. Accidental: one "Test" label. The (i) on the Drucken button is part of the button (see A19).
2. Job 3, 13:28:36. Intentional: "Nr." + counter, 3 copies (A23, B4).

## Results by checklist box

| Box | Result | Files |
|---|---|---|
| A3 | Toolbar "Rahmen" (tape only) opens a menu of **6 styles**: Ohne, thin, medium and thick solid, dotted, dashed. The border is drawn **around the text object, not the tape edge**, and the text shrinks to fit inside it. | p2-25 (menu), p2-26-* |
| A9 | 6 mm, Einpassen, "Test"/"Zeile zwei": both lines fit by auto-shrinking (shown as **14 pt**). Centred. Length stays at the **4,00 cm minimum**. | p2-23 |
| A10 | 24 mm, same text: **48 pt**, auto length **5,61 cm**. | p2-24 |
| A11 | 12 mm, Ohne, 72 pt: text is **clipped top and bottom** (not refused, not shrunk). Auto length grows to **6,78 cm**. In Automatisch mode the greyed length field shows the computed length. | p2-16 |
| A12 | 12 mm, single "A" (and "Test" at 24 pt), Automatisch: **4,00 cm = minimum auto length**. | p2-15 |
| A13 | Länge = **Automatisch · Fest**. In Fest mode the field (`LabelLengthTB`, cm, 2 decimals) **clamps to 4,00 cm minimum** (typed 0 / 0,5 / 1 / 2,5 / 3 → 4,00; the spinner won't go lower) and **325,12 cm maximum** (= 128 in; typed 999). Fixed 4 cm with long text: **Einpassen shrinks** the text, **Ohne clips** it at the object frame (centred part visible). **No warning dialog** either way. | p2-14, p2-17…21 |
| A14 | Paper Adresse 28×89, ~60-character line: **Einpassen shrinks** to fit one line. **Ohne keeps the size and clips at the right edge** of the object. No wrap, no warning. | p2-35, p2-36 |
| A15 | Tape (i) (status bar, next to "12 mm (1/2 Zoll)") opens a popup titled with the width and an **SKU table**: SKU · Farbe · Rollen pro Kiste · Etiketten pro Rolle · Material · "Kaufen" link, plus a photo. 12 mm: 45010–45012 black/blue/red on clear, 45013–45015 black/blue/red on white, 45016–45019 black on blue/red/yellow/green, 45020 white on clear, 45021 white on black. All "Klebend", 5 per box. | p2-30 (.png/.txt) |
| A16 | Paper (i) on the card "Adresse 28 mm × 89 mm" opens the same kind of popup: 1960080 Braun / 1960102 Grün / 1960101 Rot (130 per roll, 1 per box, "Festliche Etiketten"), 13188 (S0722360) Weiß 130/24, 99010 (S0722370) Weiß 130/2, 99011 (S0722380) Gelb/Grün/Rosa/Blau 130/4 (all Klebend). | p2-33 (.png/.txt) |
| A17 | Confirmed n/a as a setting. Tape colour only appears in the (i) SKU catalogue, as purchase info. | p2-30 |
| A18 | Breite drop-down: **6 mm · 9 mm · 12 mm · 19 mm · 24 mm**. | p2-13 |
| A19 | The small (i) on the big Drucken button is **part of the button**: clicking it **prints**. It has no popup. The button tooltip carries the printer state ("Bereit"; earlier "Offline"; see the mismatch note below). | p2-31 |
| A23 | During printing (3 copies), DYMO shows **no progress or cancel dialog**. The Windows tray shows a printer icon. **The copies field resets to 1** about 1.5 s after Drucken, and the summary goes back to "1 Etikett wird gedruckt." One spooler job carries all 3 pages. | p2-42-* (30 frames + log) |
| A24 | Copies = 3 → **"3 Etiketten werden gedruckt."** (singular: "1 Etikett wird gedruckt."). | p2-37 |
| B4 | **Counter increments per copy**: the canvas showed "Nr. 001" before printing and **"Nr. 004"** after printing 3 copies, so the printed tapes are 001/002/003 and the counter keeps its value for the next print. *Please confirm on the physical tapes.* | p2-40, p2-42-00/29 |
| Discrepancy | **Adresse 28×89 has 12 layouts** (11 + blank) in both "Alle" and "Adressetiketten". The "14" probably comes from Versand 54×101, which has 14. | p2-34 |

## New findings (not on the checklist)
- **Label-type mismatch warning:** with a 12 mm cassette loaded and 6 mm or 24 mm selected, the Drucken tooltip becomes
  *"Seit der letzten Ausgabe an diesen Drucker hat sich der Etikettentyp geändert."* So DYMO tracks the media last printed
  (or reported) per printer and warns when it changes. With 12 mm selected it shows "Bereit".
- **Unsaved-changes prompt on switching label type:** *"Das aktuelle Etikett wurde geändert. Möchten Sie das Etikett speichern,
  bevor Sie fortfahren?"* with Ja / Nein / Abbrechen (`p2-41`). It doesn't appear when switching between tape widths with only text edits;
  it did appear after inserting objects on a paper label.
- With Einpassen, the font-size box shows the fitted size: 6 mm → 14, 12 mm → 24, 24 mm → 48 for the same text.

## A20–A22: tape cassette and label roll both removed (14:56–15:01)

| Box | Result | Files |
|---|---|---|
| A20 | Tape half, no cassette: **no indication anywhere in DYMO**. The printer tile looks the same, the Drucken tooltip still says **"Bereit"** and Drucken stays enabled. Windows also reports the queue as "Normal" until a job is sent. | p2-50, p2-51 |
| A21 | Label half, no roll: same, **no indication**. The tile shows "LabelWriter 450 DUO Label" and the tooltip says "Bereit". | p2-55 |
| A22 | Pressing Drucken: **DYMO shows no error dialog at all**. It behaves exactly like a successful print. The job goes to the Windows spooler and sits there as **"Printing, PaperOut, Retained"**, and the queue status flips to **PaperOut**. DYMO's tooltip stays "Bereit" even afterwards. **The counter still increments** (004 → 005), even though nothing came out. Without intervention the job prints as soon as media is reinserted. I cancelled both test jobs (4 tape, 5 label) in the spooler, so nothing printed. | p2-52-*, p2-56-* |

Implication for the ESP32 design: the 450 DUO reports "out of media" only in response to a job (as the spooler's PaperOut), not as an idle status. DYMO Label itself never tells the user. Our web UI can do better: surface the printer's status reply after sending the job, and offer to cancel or retry.

Note: after cancelling a PaperOut job, the counter still shows the incremented value (DYMO counts on Drucken, not on a successful print).
