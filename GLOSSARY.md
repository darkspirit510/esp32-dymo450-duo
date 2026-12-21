# Glossary

**Media**: the stock loaded in the printer, either a paper label size (e.g. 89 × 28 mm address) or a tape width (6, 9, 12, 19 or 24 mm). Choosing a Media picks the Label printer or the Tape printer.

**Media catalogue**: the fixed list of Media and Tape types the designer offers. It grows only with a new release, not from inside the app.

**Tape type**: the colour combination of a tape cassette (e.g. black on white). The user picks it, because the printer can't detect it.

**Printer**: the LabelWriter 450 Duo as a whole: one box holding two printers, the Label printer and the Tape printer, each with its own USB interface.

**Label printer**: the printer in the LabelWriter 450 Duo that prints on paper labels.

**Tape printer**: the printer in the LabelWriter 450 Duo that prints on D1 tape and cuts it.

**Design**: the editable document the user composes and prints: an ordered list of Elements laid out on one Media, last on top. It may be empty. Seeded from a Template, then the user's own.

**Element**: one placed item of a Design, with a box (position and size on the Media, in print orientation) and a kind: Text, Image, Line or Barcode. Never rotated. Only one Element is selected at a time.

**Text**: an Element holding one or more lines of text with its own formatting (font, style, size, fit, alignment, and invert: white text on a black box). It never wraps; it fits inside its own box.

**Image**: an Element holding a picture, printed as black and white dots (cut sharp, or dithered as a Photo) and kept whole inside its box. A Design may hold several. It may be an empty slot waiting for a picture. The picture is kept for the session only, never in the Draft.

**Line**: an Element drawn horizontally or vertically, with a thickness and a style (solid, dashed or dotted), e.g. a cut line between two halves of a label.

**Barcode**: an Element that encodes the data the user types or pastes (e.g. a link) as a machine-readable code of one symbology. QR is the only symbology so far; its size follows its box.

**Locked**: an Element that can be filled in (its text, picture or data) and formatted, but not moved, resized, duplicated, deleted or restacked. Template Elements start Locked; the user can unlock each one.

**Template**: a built-in, read-only starting point from the catalogue that seeds a new Design for a given Media with Elements, e.g. a label split into two halves. Picking one never changes the Template itself.

**Print job**: one Design on one Media with a number of copies, sent to either the Label printer or the Tape printer.

**Print orientation**: how the Design sits on the Media. Always landscape: text runs along the long side of a paper label and along the length of tape.

**Auto length**: tape only; the tape length grows with the content, down to a minimum length.

**Setup mode**: the state in which the designer offers its own open Wi-Fi network so the home Wi-Fi can be entered. It is entered only on first start or after a Wi-Fi reset, never because the home Wi-Fi dropped.

**Wi-Fi reset**: forgetting the stored home Wi-Fi, which returns the designer to Setup mode.

**Browser setting**: a preference kept in one browser (e.g. UI language, rulers shown). Each iPad, laptop or phone keeps its own.

**Device setting**: a setting kept on the designer itself (e.g. hostname, home Wi-Fi) and shared by every browser that opens it.

**Last printed Media**: for each of the Label printer and the Tape printer, the Media (and for tape, the Tape type) of its most recent Print job that printed at least one copy. A Device setting, and the designer's best guess at what is loaded; picking a Media without printing doesn't change it.

**Draft**: the Elements of the Design, without its Media or the pictures of its Images, that a browser keeps between visits. A Browser setting; it survives printing.

**Calibration offset**: a small shift, kept for each Media on the designer, that corrects where the Printer actually places the print on that Media: across it, and for paper labels also along the feed.

**Test pattern**: a print with a centre line and a mm scale, used to read off how far the print sits from the centre of the Media, which gives the correction for its Calibration offset.

**Diagnostics**: the part of the settings that shows how the designer is doing since it last started: the Device log and the Job history.

**Device log**: the recent technical messages the designer has written since it last started. They are lost when it restarts.

**Job history**: the last few Print jobs since the designer last started and how each one ended (done, failed and why). Outcomes only: the Designs themselves are not kept for reprinting.

**Version**: the one build identifier shared by the firmware and the web app it embeds, `<count>-g<shorthash>[-dirty]` (e.g. 142-gabc1234). They always match and roll back together.
