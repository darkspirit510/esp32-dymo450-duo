# Glossary

**Media**: the stock loaded in the printer, either a paper label size (e.g. 89 × 28 mm address) or a tape width (6, 9, 12, 19 or 24 mm). Choosing a Media picks the Label printer or the Tape printer.

**Media catalogue**: the fixed list of Media and Tape types the designer offers. It grows only with a new release, not from inside the app.

**Tape type**: the colour combination of a tape cassette (e.g. black on white). The user picks it, because the printer can't detect it.

**Printer**: the LabelWriter 450 Duo as a whole: one box holding two printers, the Label printer and the Tape printer, each with its own USB interface.

**Label printer**: the printer in the LabelWriter 450 Duo that prints on paper labels.

**Tape printer**: the printer in the LabelWriter 450 Duo that prints on D1 tape and cuts it.

**Design**: the editable document the user composes and prints: a set of Elements on one Media.

**Element**: one thing placed freely on a Design inside its own box: a Text, an Image, a Line or a Barcode. _Avoid_: object, item.

**Image**: an Element holding a picture, printed as black and white dots (cut sharp, or dithered as a Photo). A Design may hold several. Kept for the session only, never in the Draft.

**Barcode**: an Element that encodes data as a machine-readable code in one symbology. QR is the only symbology offered so far.

**Template**: a predefined arrangement of Elements from the built-in catalogue, optionally bound to one Media; applying it replaces the Design's Elements. _Avoid_: layout (in code, a layout is the computed placement of a Design).

**Print job**: one Design on one Media with a number of copies, sent to either the Label printer or the Tape printer.

**Printable area**: the part of the Media the Printer can print on: across, the printable band; along, the paper label's imageable length or the whole tape length. Anything outside it is not printed. _Avoid_: frame.

**Print orientation**: how the Design sits on the Media. Always landscape: text runs along the long side of a paper label and along the length of tape.

**Auto length**: tape only; the tape length grows with the content, down to a minimum length.

**Auto width**: tape only; a Text whose box grows and shrinks with its widest line while the tape has Auto length, moving the Elements after it along. Resizing the box by hand turns it off.

**Setup mode**: the state in which the designer offers its own open Wi-Fi network so the home Wi-Fi can be entered. It is entered only on first start or after a Wi-Fi reset, never because the home Wi-Fi dropped.

**Wi-Fi reset**: forgetting the stored home Wi-Fi, which returns the designer to Setup mode.

**Browser setting**: a preference kept in one browser (e.g. UI language, rulers shown). Each iPad, laptop or phone keeps its own.

**Device setting**: a setting kept on the designer itself (e.g. hostname, home Wi-Fi) and shared by every browser that opens it.

**Last printed Media**: for each of the Label printer and the Tape printer, the Media (and for tape, the Tape type) of its most recent Print job that printed at least one copy. A Device setting, and the designer's best guess at what is loaded; picking a Media without printing doesn't change it.

**Draft**: every Element of the Design except Images, without its Media, that a browser keeps between visits. A Browser setting; it survives printing.

**Calibration offset**: a small shift, kept for each Media on the designer, that corrects where the Printer actually places the print on that Media: across it, and for paper labels also along the feed.

**Test pattern**: a print with a centre line and a mm scale, used to read off how far the print sits from the centre of the Media, which gives the correction for its Calibration offset.

**Diagnostics**: the part of the settings that shows how the designer is doing since it last started: the Device log and the Job history.

**Device log**: the recent technical messages the designer has written since it last started. They are lost when it restarts.

**Job history**: the last few Print jobs since the designer last started and how each one ended (done, failed and why). Outcomes only: the Designs themselves are not kept for reprinting.

**Version**: the one build identifier shared by the firmware and the web app it embeds, `<count>-g<shorthash>[-dirty]` (e.g. 142-gabc1234). They always match and roll back together.
