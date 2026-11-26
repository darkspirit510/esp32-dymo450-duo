# DYMO Label (DLS 8.7.4) — functional capture for a web rebuild

Captured 2026-11-26 from the running `DLS.exe` (German UI, WPF) by UI Automation + screenshots.
Printer attached: **LabelWriter 450 DUO** (two "printers": *Label* roll and *Tape* cassette).

> **Text only in this repo.** The screenshots (`*.png`, ~115 MB) and the PowerShell capture scripts (`tools/`) are kept
> off-repo by the maintainer and are not committed. A reference to `screens/NNN-name.png` has a matching control-tree dump at
> `ui-tree/NNN-name.txt` (pass 2: `pass2/p2-NN-*.txt` where one exists), which holds the same labels, values and tooltips.
> Local user paths in the dumps are replaced with `C:\Users\user`.

| Where | What |
|---|---|
| `screens/` | Screenshots of every view, menu, panel and dialog (numbered, see index below) |
| `screens/labeltypes/` | For each of the 29 label types: the "Layout auswählen" popup and the canvas after applying every layout |
| `ui-tree/` | Full control tree per screenshot: control type, AutomationId, label, value, tooltip, enabled state, position |
| `menus-raw.md` | Complete menu tree with AutomationIds (font submenu = installed system fonts) |
| `label-types-raw.md` | Label types per category |
| `label-types-and-layouts.md` | Every label type × layout, with objects placed on the label, orientation and size |
| `object-property-options.md` | All dropdown option lists in the object property dialogs |
| `../tools/` | The PowerShell scripts that produced all of this (re-runnable) |
| `pass2/PASS2.md` | **Pass 2 with the printer attached**: tape fit/length rules, (i) SKU popups, borders, printing behaviour, counter-per-copy |

---

## 1. Main window layout (`screens/001-main.png`)

```
┌ Menu: Datei Bearbeiten Ansicht Format Einfügen Layout Adressbuch Hilfe ───────────────┐
├ Mode bar: [Etiketten entwerfen und drucken] [DYMO Online] ............ [Etiketten kaufen]┤
├──────────── Left panel (tabs) ─────┬── Toolbar 1: Neues Etikett · Zuletzt verwendete    ┤
│ [Etiketten][Einfügen][Adressbuch]  │   Layouts ▾ · Speichern · Drucken · Einfügen+Drucken│
│                                    │   · Rückgängig · Bildschirmfoto · Rahmen ·           │
│  (content depends on tab, §2)      │   Hochformat / Querformat                           │
│                                    ├── Toolbar 2: Font ▾ · Size ▾ · A- · A+ · Textskal.▾ │
│                                    │   · F K U (S) · H-Align ▾ · V-Align ▾ · Eigensch... │
│                                    ├── Rulers (cm) + WYSIWYG canvas (label on grey)      │
│                                    ├── Status: <type> (i) · <W × H> · [Breite▾ Länge▾    │
│                                    │   <x cm>] (tape only) ............ Zoom % slider ⤢   │
│  Sub-tabs (Etiketten tab only):    ├── Print area: printer tile ▾ · [Beide Rollen] ·      │
│  Etikettenarten / Gespeicherte /   │   (Standard/Langlebig) · (address-book print mode) ·│
│  Zuletzt gedruckte Etiketten       │   Anzahl der Exemplare [1⇕] · [DRUCKEN] · "1 Etikett│
└────────────────────────────────────┴───  wird gedruckt."                                ┘
```

Key AutomationIds (useful as component names): `LabelTypesListBox`, `LabelTypeCategoryCmb`, `RecentTemplatesComboBox`,
`FontFamilyComboBox`, `FontSizeComboBox`, `TextFitComboBox`, `BoldButton`, `ItalicButton`, `UnderlineButton`,
`HorizAlignToolbarMenuItem`, `VertAlignToolbarMenuItem`, `MoreOptionsBtn`, `PotraitModeBtn`, `LandscapeModeBtn`,
`DesignScrollViewer` (canvas), `ObjectEditFrame` (selected object frame with 8 resize + 4 move handles),
`TapeWidthComboBox`, `ContinuousLabelLengthModeComboBox` (Automatisch/Fest), `LabelLengthTB`, `DesignZoomSlider`,
`ZoomToFitButton`, `SelectPrinterComboBox`, `UseAutoRollCheckBox`, `mediaTypeDefault/Durable`, `PrintCopiesTextBox`,
`PrintButton`, `PrintTotalTextBlock`, `PrintCurrentLabelRBtn`/`PrintAllAddressesRBtn`.

Toolbar 2 is context-sensitive: it is disabled/greyed when the selected object has no text (e.g. image, barcode).

## 2. Left panel

### 2a. Etiketten → Etikettenarten (`030…039-labeltypes-*.png`)
- Dropdown **Anzeigen**: Alle · Zuletzt verwendete · — LabelWriter-Etiketten — · Adressetiketten · Versandetiketten ·
  Hängeregister · Namensschilder · Mehrzweck · Langlebige · Preisschilder · Bandetiketten. (Full mapping in `label-types-raw.md`.)
- List of label type cards: preview, name, size (mm), **(i)** details button, **blue arrow** = "Layout auswählen".
- **Clicking a card opens the "Layout auswählen" pseudo-modal** (an anchored popup with a title bar, close ✕, resize grip)
  showing thumbnails of all layouts for that label size. Choosing a thumbnail replaces the canvas content with that layout
  and switches the active printer roll (Label vs Tape). Closing without choosing leaves the canvas unchanged.
- Tape types (6/9/12/19/24 mm) have **no layouts**: clicking applies the tape directly; the status bar then shows
  `Breite` (tape width) and `Länge` (Automatisch | Fest + length in cm).

### 2b. Gespeicherte / Zuletzt gedruckte Etiketten (`020`, `021`)
File browsers over the label folder and print history (thumbnails).

### 2c. Einfügen tab (`050-tab-insert.png`)
"Etikettenobjekte — Doppelklicken oder durch Ziehen in das Etikett einfügen":
Adresse · Text · Zähler · Datum und Uhrzeit · Barcode · Form · Bild · Textbogen.
Below (resizable splitter): **Clipart** library — collapsible categories (Elektrische Symbole, Formen, Geschäft, …),
"Alles anzeigen / Alles ausblenden", delete + add (own clipart) buttons.

### 2d. Adressbuch tab (`051-tab-addressbook.png`)
- Search box, address-book selector (e.g. "Beispieladressbuch").
- Check-list of contacts (multi-line entries), select-all checkbox, footer "13 Einträge · 0 ausgewählt", Löschen.
- "Aktuelle Adresse" multi-line editor + Neu / Speichern / Abbrechen, "Archivieren als" dropdown.
- While this tab is active the print area gains: ◉ Nur das Etikett im Arbeitsbereich drucken / ○ Alle im Adressbuch
  ausgewählten Adressen drucken, and a yellow hint bar above the status bar.

## 3. Label types and layouts
29 types (24 LabelWriter sizes + 5 tapes). Layouts per type range 0–14, all with a final blank layout.
See `label-types-and-layouts.md` — each entry lists the objects the layout places (names such as TEXT, TEXT_1,
ADRESSE, BARCODE, Bild), orientation and resulting W×H, with a screenshot.

Data model hint: `LabelType { id, name, category[], widthMm, heightMm, media: label|tape, durable? }`,
`LayoutTemplate { id, name, labelTypeId, orientation, objects[] }`.

## 4. Label objects and their properties (`3xx-*.png`, `object-property-options.md`)
Every object has a properties dialog (`Eigenschaften…`, menu Bearbeiten → Objekteigenschaften, or double-click)
with two tabs.

**Erweitert (common to all):** Objektränder L/R/O/U (cm) · Objektskalierung (Auto [only auto-length labels] / Fest /
Füllen [only fixed-length]) · Objektname · Position & Größe (L, O, B, H in cm; read-only when auto) · Drehung 0/90/180/270.

**Allgemein per type:**
| Object | Fields |
|---|---|
| Adresse | Intelligent Mail barcode (Oben/Unten/Ohne) · Feste Adresse · Text-/Hintergrundfarbe · Spiegeln · Textskalierung (Ohne/Einpassen/Autom. anpassen) · H-align (Links/Zentriert/Rechts/Block zentrieren) · V-align (Oben/Mitte/Unten) |
| Text | as Adresse + Vertikaler Text, "Funktion als variables Objekt" |
| Zähler | Freier Text Vor/Nach · Start · Schrittweite · Breite · Führende Nullen · Schriftart… · colours · Vertikaler Text · Spiegeln · Textskalierung · alignment |
| Datum und Uhrzeit | Date format (17 options incl. Ohne Datum, system long/short, `26.11.2026`, `26-Nov-26` …) · time options · prefix/suffix · font/colours · alignment |
| Barcode | Typ (Code39, Code39CS, Code128 Auto/A/B/C, 2of5, UPC-A/E, EAN-8/13, Codabar, Code39/Codabar Library L/R, Code128 EAN, ITF-14, PDF417, QR Code) · Daten: fixed value (+ variable flag) **or linked to another object** · Ausrichtung · Größe (Klein/Mittel/Groß) · Text anzeigen (Ohne/Oben/Unten) + Schriftart… |
| Form | Rechteck / Ellipse / horizontale Linie / vertikale Linie · Linienstärke (Ohne,1,3,5,7) · Linienfarbe · Füllfarbe · preview |
| Textbogen | Anzeigetext · variabel · Spiegeln · Geschlossener Kreis / Oberer / Unterer Bogen · zentrieren relativ zu Oben/Unten · font/colours |
| Bild | Preview · Quelle: Zwischenablage / Live-Videokamera / Standardlogo / Datei (Durchsuchen) · H/V-align · Skalieren (Ohne/Vergrößern/Proportional) · Rahmen Typ + Farbe · Video device |

Colour dropdowns: Ohne, Weiß, Schwarz (+ colour swatches).

## 5. Menus (full tree in `menus-raw.md`, screenshots `010…017-menu-*.png`)
- **Datei:** Öffnen · Speichern · Speichern als · Als Layout speichern · DYMO Stamps · Daten importieren und drucken ▸ Neu ·
  LabelManager 500TS-Optionen · Drucken · Anderer Etikettendrucker ▸ · Netzwerkdrucker hinzufügen · Beenden
- **Bearbeiten:** Undo/Redo · Cut/Copy/Paste/Delete/Select all · Smart Paste (Zwischenablage / Datei) · Objekteigenschaften · Voreinstellungen
- **Ansicht:** panel switches · Zoom (25–400 %, In Fenster einpassen) · Fenster vergrößern/verkleinern
- **Format:** Schriftart ▸ · Schriftgröße (8–72) · Textskalierung · F/K/U/Strikeout · H-/V-Ausrichtung
- **Einfügen:** Adresse · Text · Barcode · Zähler · Datum und Uhrzeit · Form · Textbogen · Clipart · Bild… · Symbol…
- **Layout:** Etikettausrichtung (Hoch/Quer) · Rahmen · Objekte ausrichten… · Objekt drehen · Objektgröße anpassen… · Nach vorne / Nach hinten
- **Adressbuch:** Address Fixer · Standard-Absender einfügen · Datenquelle (Outlook / DYMO) · Im Adressbuch speichern · Neu/Öffnen · Import/Export
- **Hilfe:** Inhalt · Bedienungsanleitungen · DYMO Online · Etiketten kaufen · Support · Updates · Registrieren · Info

## 6. Dialogs (`100…105-*.png`)
- **Voreinstellungen** (6 tabs): *Benutzerdaten* (Standard-Absender text, Standardlogo + Durchsuchen) · *Allgemein*
  (Sprache, Standort, Maßeinheiten Zoll/Metrisch, Lineale einblenden, Standardschriftart "Arial, 12 pt" + Ändern, telemetry opt-in) ·
  *Funktionsweise* (suppress save confirmation, suppress size warning, "Einfügen löst Druck aus", default copies, start label:
  last used / fixed file, Adressbuch-Schlüsselwörter) · *Ordner* (default label + address-book folders) ·
  *LabelWriter-Drucker* (Druckqualität Text / Barcode und Grafiken / Auto) · *Banddrucker* (alignment L/C/R; between labels:
  cut after each / print cut marks).
- **Datenimport- und Druck-Assistent**: 3-step wizard — 1 choose data file (.xls/.csv/DB) + layout, 2 place data fields
  on the layout, 3 choose rows to print.
- **Netzwerkdrucker hinzufügen**, **Als Layout speichern** (standard Windows save dialog, default folder "Recent Layouts"), **Info** (version 8.7.4.48936).

## 7. Suggested web data model
```ts
LabelDocument { labelTypeId; orientation: 'portrait'|'landscape'; tape?: { widthMm; lengthMode: 'auto'|'fixed'; lengthCm };
                objects: LabelObject[]; borderStyle? }
LabelObject   { id; name; type: 'address'|'text'|'counter'|'datetime'|'barcode'|'shape'|'circularText'|'image';
                xCm; yCm; wCm; hCm; marginsCm{l,r,t,b}; scaling: 'auto'|'fixed'|'fill'; rotation: 0|90|180|270;
                zIndex; ...typeSpecificProps }
TextStyle     { font; sizePt; bold; italic; underline; color; background; fit: 'none'|'shrink'|'auto';
                hAlign: 'left'|'center'|'right'|'block'; vAlign: 'top'|'middle'|'bottom'; mirror; vertical }
AddressBook   { id; name; contacts: { id; text (multi-line); keywords[] }[] }
PrintJob      { printer; roll: 'left'|'right'|'auto'; media: 'standard'|'durable'; copies; mode: 'current'|'selectedAddresses' }
Preferences   { defaultSender; logo; units; showRulers; defaultFont; ... }
```
A label is rendered per address/data row when printing from the address book or the import wizard (counters increment
per copy; barcodes can be linked to another object's text).

## 8. Not covered / gaps
- Nothing was saved or imported; file-picker contents are not captured. Prints: see pass 2 (2 tape jobs; physical output not photographed).
- Import wizard steps 2–3 need a data file; only the intro page is captured.
- "Objekte ausrichten / drehen / Größe anpassen" and Symbol menus need a selected object; Rahmen is covered in pass 2 (A3).
- Clipart category contents, "Gespeicherte Etiketten" with real files, DYMO Online/Etiketten kaufen (web links) not captured. (i) popups: pass 2 A15/A16.
- One layout-popup screenshot (Grosses Rechteck/3,5-Zoll-Diskette) failed to save (path length); its per-layout canvases exist.

## 9. Handoff: status of every box in the screenshot checklist (issue #6)
All boxes are settled. Details: pass 1 in the sections above and the issue's "Capture pass 1" comment; pass 2 in `pass2/PASS2.md`.

| Box | Status | Where |
|---|---|---|
| A1, A2, A4–A8, A25 | Done (pass 1) | sections 1, 4, 5, 6; issue comment |
| A3 | Done: tooltip (pass 1), border result (pass 2) | PASS2 A3 |
| A9–A16, A18, A19, A23, A24 | Done (pass 2) | PASS2 |
| A17 | n/a: no tape colour setting; colours only in the (i) SKU table | PASS2 A17 |
| A20–A22 | Done (pass 2): no indication, no error dialog; spooler shows PaperOut | PASS2 last section |
| B1–B3, B5, B6 | Done (pass 1) | `label-types-and-layouts.md`, section 3/4 |
| B4 | Done (pass 2): counter increments per copy *and* per Drucken press, even if nothing prints | PASS2 B4, A22 |
| Discrepancy "14 layouts" | Adresse 28×89 has 12; Versand 54×101 has 14 | PASS2 |

Practical notes for anyone re-running the capture:
- The small (i) on the Drucken button is part of the button: clicking it **prints**. Hover only.
- With the media removed, a print job waits in the Windows spooler and comes out once media is reinserted. Cancel it in the queue.
- Switching label type after edits asks to save (Ja/Nein/Abbrechen). This dialog is invisible to UI Automation; click it via Win32 (`FindWindow('#32770','DYMO Label')` and send `BM_CLICK` to the "Nein" button).
- The screen is high-DPI: screenshot pixels are not mouse coordinates. Use element rectangles from UI Automation for clicks.
