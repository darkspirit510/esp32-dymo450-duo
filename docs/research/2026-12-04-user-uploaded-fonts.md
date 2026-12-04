# User-uploaded fonts kept in the browser

Date: 2026-12-04
Question: The designer bundles only Arimo and Archivo Narrow (both OFL 1.1), because most other fonts have licences that (probably) forbid bundling. Could a settings option let users upload their own fonts and keep them in the browser's storage? Is it technically possible on a page served over plain HTTP from the ESP32, and does it change the licensing picture?

## TL;DR verdict

**Yes, it is technically possible, but not in localStorage. Use IndexedDB, and treat the stored font as a cache the user may have to refill.**

- **Loading works on plain HTTP.** `<input type=file>` → `File.arrayBuffer()` → `new FontFace(name, buffer)` → `document.fonts.add(face)`. None of these APIs is `[SecureContext]` ([CSS Font Loading][CSSFL]; [File API IDL][FILEAPI]; [MDN secure-context list][MDNSC]). The canvas 2D `font` attribute must use any `FontFace` "visible to the font style source object" once it has loaded. For an `OffscreenCanvas` on the main thread, which is what `render.ts` and `CanvasTextMeasure.ts` use, that means `document.fonts` ([HTML canvas, font source][HTMLFONT]). Accepted formats are TTF/OTF, WOFF and WOFF2, including variable fonts. Reject TTC/OTC collections (see §1).
- **Storage: IndexedDB with an `ArrayBuffer`.** It is not secure-context-only ([IndexedDB IDL][IDB]). localStorage holds strings only, about 5 MiB per origin ([HTML Web Storage][WEBSTORAGE]; [MDN quotas][MDNQ]), and base64 adds a third ([RFC 4648 §4][B64]). Cache API, OPFS and `navigator.storage` (`persist()`, `estimate()`) are all **unavailable on `http://dymo.local`** because they are `[SecureContext]` ([Service Workers §5.3][SW]; [Storage Standard §8][STORAGE]).
- **Secure-context gotchas:** you cannot ask for persistent storage, cannot read quota or usage, and Local Font Access (`queryLocalFonts`) is out. That API is secure-context-only and Chromium-desktop-only ([Local Font Access spec][LFA]; [BCD][BCDWIN]).
- **Durability:** all data is best-effort and can be evicted as a whole origin ([Storage Standard §7.1][STORAGE]). **Safari deletes all script-written storage, IndexedDB included, after 7 days of browser use without interaction with the site** ([WebKit tracking prevention][WKTP]). An occasional user on an iPhone will therefore lose the font. Fonts are also per origin and per browser: `http://dymo.local`, the raw IP and a renamed hostname each need their own upload, as does each phone or PC ([HTML origin][ORIGIN]). This is the same as for the Draft today ([GLOSSARY.md](../../GLOSSARY.md) "Browser setting").
- **Licensing:** the project would ship and redistribute no font, so the bundling problem goes away for the project. But the licence texts do not all allow the *user* to do this. OFL and Apache allow it. Windows-supplied fonts may not be "copy[ied] … to other computers" ([MS font FAQ][MSFAQ]). Adobe Fonts forbids copying fonts "from the locations or folders on your Computer where we have installed such Licensed Fonts" ([Adobe Fonts terms 3.4(E)(7)][ADOBE]). A typical Monotype single-user EULA limits use to a Licensed Unit of one Workstation and forbids copies beyond one backup ([Monotype EULA §2, §8, §13][MONO]). **Never store user fonts on the ESP32 or share them between browsers.** That would make the device a font server ([Monotype EULA §4][MONO]) and the project a distribution channel. Not legal advice; see §4.
- **Recommendation:** an optional "Your fonts" section in Settings, backed by IndexedDB. One upload per face (Regular, Bold, Italic, Bold Italic), and a licence notice telling users to upload only fonts they may install on this device. Bundled fonts stay the guaranteed default. A missing user font must never fall back silently into a print (§5).

---

## 1. Technical feasibility in a non-secure context

### What "secure context" means here

`http://dymo.local` and `http://192.168.x.y` are **not** potentially trustworthy origins. Only `https`/`wss`, loopback (127.0.0.0/8, ::1), `localhost`/`*.localhost`, `file` and origins the user configured as trustworthy pass the check. "Neither origin's domain nor port has any effect" ([Secure Contexts §3.1][SECCTX]). So every API marked `[SecureContext]` is missing from the designer.

### Reading the file

- `Blob` (and therefore `File`) is `[Exposed=(Window,Worker), Serializable]` and has `arrayBuffer()`. There is no `[SecureContext]` on it ([File API §3][FILEAPI]).
- MDN's list of secure-context-only features does not include `FileReader`, `FontFace`, IndexedDB or localStorage ([MDN features restricted to secure contexts][MDNSC]).

### Registering the font

- IDL: `constructor(CSSOMString family, (CSSOMString or BufferSource) source, optional FontFaceDescriptors descriptors = {})`. A `BufferSource` goes into `[[Data]]`. The UA then "asynchronously, attempt[s] to parse the data in it as a font". On success `status` becomes `"loaded"`. On failure the promise rejects with a `SyntaxError` DOMException and `status` becomes `"error"` ([CSS Font Loading §2.1][CSSFL]).
- A constructed face is **not** added to any FontFaceSet automatically. `document.fonts.add(face)` does that, and `add()` does not trigger loading itself ([CSS Font Loading §3][CSSFL]). With binary data, parsing starts in the constructor, so `await face.loaded` and then `document.fonts.add(face)` is enough.
- MDN confirms that binary sources are "an `ArrayBuffer` or a `TypedArray`" and that a source that "cannot be loaded" gives `SyntaxError` / `status = error` ([MDN FontFace()][MDNFF]). The constructor ships in Chrome 35, Firefox 41 and Safari 10 ([BCD api/FontFace][BCDFF]).
- No `[SecureContext]` appears in the CSS Font Loading IDL. The interfaces are only `[Exposed=(Window,Worker)]` ([CSSFL][CSSFL]).

### Does canvas text use it?

- Per the spec: "any fonts embedded using @font-face or loaded using FontFace objects that are visible to the font style source object must therefore be available once they are loaded … If a font is used before it is fully loaded … it must be treated as if it was an unknown font, falling back to another" ([HTML canvas `font`][HTMLFONT]).
- For an `OffscreenCanvas`, the font source is "global's associated Document" when the global is a Window, or the WorkerGlobalScope otherwise ([HTML canvas font source steps][HTMLFONT]). The designer creates its `OffscreenCanvas` on the main thread (`web/src/render/render.ts`, `web/src/render/CanvasTextMeasure.ts`), so `document.fonts.add()` makes the face available to both `fillText` and `measureText`. If rendering ever moves into a Worker, the face must be added to that worker's `self.fonts` instead.
- **Consequence:** the silent fallback is the dangerous part. A label measured or printed before the user font has loaded comes out in a different font, with no error.

### Which formats

| Input | Result | Source |
|---|---|---|
| TTF / OTF (sfnt `0x00010000`, `OTTO`, `true`) | Accepted. Sanitised by OTS. | [CSS Fonts 4 §11.2 format table][CSSF4FMT]; Gecko `IsValidSFNTVersion` ([gfxFontUtils.cpp L1012–1031][GECKO_FU]); Chromium default branch to OTS ([web_font_decoder.cc L244–249][CR_WFD]) |
| WOFF 1.0 | Accepted. OTS decompresses it. | Chromium `kWoffTag` branch ([web_font_decoder.cc L235–243][CR_WFD]); Gecko `wOFF` detection ([gfxFontUtils.cpp L1034–1043][GECKO_FU]) |
| WOFF 2.0 | Accepted. Decoded to sfnt, then OTS. | Chromium `kWoff2Tag` branch ([web_font_decoder.cc L201–234][CR_WFD]); [W3C WOFF2 REC][WOFF2] |
| Variable fonts | Accepted. The `@font-face`/FontFace `font-weight` descriptor takes a range (`<font-weight-absolute>{1,2}`), so one face can cover 100–900. | [CSS Fonts 4 font-weight descriptor][CSSF4WD] |
| TTC / OTC collections | **Do not rely on them.** Firefox's type sniffing knows only single sfnt, WOFF and WOFF2, so `ttcf` is `GFX_USERFONT_UNKNOWN` and is dropped. OTS returns "the whole collection" when no index is given. The WOFF2 REC notes that for collections "no user agent is yet shown to _use_ them after decoding". | [gfxFontUtils.cpp L1021–1049][GECKO_FU], [gfxOTSUtils.h L156–174][GECKO_OTSU] (unknown type → size hint 0 → reject, [gfxUserFontSet.cpp L196–206][GECKO_UFS]); [OTS header L191–194][OTSH]; [WOFF2 status][WOFF2] |
| EOT, SVG fonts | Out of scope (legacy/deprecated). | [CSS Fonts 4 §11.2][CSSF4FMT] |

Size: Chromium refuses web fonts larger than 128 MB, decompressed or raw ([web_font_decoder.cc L64–69, L269–272][CR_WFD]). That is irrelevant for Latin fonts, but a full CJK font can be tens of MB, which matters for storage (§2).

## 2. Persistence

### Options compared

| Store | Works on `http://dymo.local`? | Holds binary? | Limit | Verdict |
|---|---|---|---|---|
| localStorage | Yes | No, `DOMString` values only ([HTML Storage IDL][WEBSTORAGE]) | "up to 5 MiB of local storage … per origin" ([MDN][MDNQ]). `QuotaExceededError` when full ([HTML][WEBSTORAGE]) | **No.** Base64 makes a font 4/3 larger ([RFC 4648 §4][B64]). It shares the 5 MiB with the Draft, and `SafeStorage` would silently drop the write. |
| IndexedDB | Yes. `indexedDB` on `WindowOrWorkerGlobalScope` has no `[SecureContext]` ([IndexedDB 3.0][IDB]) | Yes. Records go through StructuredSerializeForStorage and can be `File`, `Blob` or `ArrayBuffer` ([IndexedDB §2.3][IDB]; [File API: Blob is Serializable][FILEAPI]) | Chromium up to 60 % of disk; Firefox min(10 % of disk, 10 GiB) per site group; Safari about 60 % of disk per origin (macOS 14 / iOS 17+) ([MDN quotas][MDNQ]) | **Yes.** |
| Cache API | **No.** `[SecureContext, SameObject] readonly attribute CacheStorage caches` ([Service Workers §5.3][SW]); "always rejects with a SecurityError on untrusted origins" ([MDN CacheStorage][MDNCACHE]) | – | – | Out |
| OPFS (`navigator.storage.getDirectory()`) | **No.** The whole `StorageManager` interface and the `NavigatorStorage` mixin are `[SecureContext]` ([Storage Standard §8][STORAGE]; [MDN getDirectory][MDNOPFS]) | – | – | Out |

### Quota, eviction, persistence

- Every bucket starts "best-effort". It becomes "persistent" only when the `persistent-storage` permission is granted ([Storage Standard §4.5, §5][STORAGE]). Under storage pressure the UA "should clear … local storage buckets whose mode is 'best-effort'", and a bucket "must be cleared in its entirety" ([Storage Standard §7, §7.1][STORAGE]). MDN: the least recently used origin goes first, and "all of its data, not parts of it, is deleted at the same time" ([MDN quotas][MDNQ]).
- **`navigator.storage.persist()` and `estimate()` are not available on the designer**, because `StorageManager`/`NavigatorStorage` are `[SecureContext]` ([Storage Standard §8][STORAGE]). The only signal is a `QuotaExceededError` on write.
- **Safari / WebKit:** with cross-site tracking prevention on (the default), ITP "deletes all cookies created in JavaScript and all other script-writeable storage after 7 days" of browser use without user interaction (click, tap, keyboard; scrolling does not count) with the site. This covers IndexedDB and LocalStorage. The "first-party domain of home screen web applications is exempt" ([WebKit tracking prevention][WKTP]; [MDN quotas][MDNQ]). The rule applies to every browser on iOS that uses WebKit.
- Because the Draft (localStorage) and the fonts (IndexedDB) live in the same origin's bucket, eviction or the ITP purge removes **both together**. A Draft that points at an evicted font can still happen when the user deletes a single font, clears only some site data, or opens the same Draft from another origin.

### Origin and device scoping

- Storage is keyed by origin (scheme, host, port) ([Storage Standard §4.2][STORAGE]; [HTML origin][ORIGIN]). `http://dymo.local`, `http://192.168.1.50` and a renamed `http://labels.local` are three separate stores. After a hostname change the user starts with no uploaded fonts and no Draft, exactly as the Draft already behaves ([GLOSSARY.md](../../GLOSSARY.md) "Browser setting").
- Each browser on each device keeps its own copy. Nothing syncs, which is also what the licences in §4 want.
- The Storage Standard notes that keys "[are] expected to change" with client-side storage partitioning ([§4.2][STORAGE]). That affects third-party iframes, not the designer as a top-level page.

## 3. Alternatives that avoid uploads

### Local Font Access API (`window.queryLocalFonts()`)

- The IDL is `[SecureContext] partial interface Window { Promise<sequence<FontData>> queryLocalFonts(...) }`. It needs transient activation and the `local-fonts` permission ([Local Font Access §6.2, §5.1][LFA]). It is a WICG Community Group report, "not … on the W3C Standards Track" ([LFA status][LFA]).
- Support: Chrome desktop 103+. **Not** Chrome Android, Firefox or Safari. Flagged experimental ([BCD api/Window.json `queryLocalFonts`][BCDWIN]; [MDN][MDNLFA]).
- **Verdict: unusable.** It needs HTTPS, and it would not reach phones or iPads anyway.

### Naming an installed font (`font-family: "X"` or `local("X")`)

- Font matching looks up a name "among fonts defined via @font-face rules and then among available installed fonts". "The set of installed fonts available to the Font Matching Algorithm is explicitly undefined." UAs "may alternatively choose to not initially expose any user-installed fonts to aid privacy" ([CSS Fonts 4 §5][CSSF4MATCH]).
- **Safari/WebKit** exposes "only … web fonts and fonts that come with the operating system", "but not locally user-installed fonts" ([WebKit tracking prevention][WKTP]).
- **Firefox** in Enhanced Tracking Protection *Strict* restricts "the visibility of fonts to websites … to system fonts and language pack fonts" ([Firefox 119 release notes][FX119]; [bug 1736005][BZ1736005]).
- **Windows-supplied fonts on Windows:** Microsoft explicitly allows naming them in a CSS font stack. "The 'use' of the font occurs on the Windows device, not on your web server" ([MS font FAQ, Web][MSFAQ]).
- **Practical problem:** whether an installed font is present cannot be detected reliably. The repo already notes that `document.fonts.check` is `true` when no face matches (`web/src/fonts/loadBundledFonts.ts`), and the spec says an unknown font silently falls back ([HTML `font`][HTMLFONT]). A typed-in font name could print in a fallback font with no warning, which breaks the "a fallback font never reaches a label" rule in `loadBundledFonts.ts`.
- **Verdict:** cheap, and clean licence-wise for OS fonts on the same device, but unreliable across Safari, Firefox Strict and phones. At most a secondary "advanced" option.

## 4. Licensing: what the texts say

*This is a reading of the licence texts, not legal advice. Wherever a clause is open to interpretation it is marked as such.*

**The project's position changes completely.** With uploads, the firmware and web app contain no third-party font and redistribute nothing. The user's browser reads the user's own file, keeps it in that browser's storage, and rasterises a label locally. Only 1-bit raster rows reach the ESP32 ([v1-spec "6. Fonts"](../v1-spec.md); the earlier [feasibility note §4][FEAS]). The question moves from "may the project bundle X?" to "may the user install X in a browser on this device?", and the answer depends on X's licence.

| Licence | What the text says | Fit for "upload into my browser and print labels" |
|---|---|---|
| **SIL OFL 1.1** | Grants rights "to use, study, copy, merge, embed, modify, redistribute, and sell". The fonts "can be bundled, embedded, redistributed and/or sold with any software". The licence requirement "does not apply to any document created using the Font Software" ([OFL 1.1][OFL]) | Fine. |
| **Apache 2.0** | Section 2 grants reproduce, derivative works, display and distribute rights. The Section 4 conditions bind redistribution only ([Apache 2.0][APACHE]) | Fine. |
| **Windows-supplied fonts** | "you may not redistribute the Windows fonts. You may not copy them to other computers or servers, and you may not convert them to other formats." Print output and graphics files are unrestricted (outside home/student/non-commercial apps). A printer may temporarily receive fonts "to improve printing performance". Converting to WOFF/WOFF2 is not permitted ([MS font redistribution FAQ][MSFAQ]) | **Uploading on the same Windows PC is unclear.** It is a copy into browser storage on the same computer, and the FAQ neither permits nor forbids that explicitly. **Copying the file to a phone, iPad or Mac to upload it there is a copy "to other computers", which is not allowed.** Naming the font in CSS on the Windows machine is explicitly fine (§3). Print output is fine. |
| **macOS-supplied fonts** | "you may use the fonts included with the Apple Software to display and print content while running the Apple Software; however, you may only embed fonts in content if … permitted by the embedding restrictions" ([macOS Sequoia SLA §2.E][APPLESLA]) | Use in a browser on the Mac to print is display and print "while running the Apple Software". **Uploading on a non-Apple device or another machine falls outside this grant** (interpretation). |
| **Adobe Fonts (Creative Cloud)** | Prohibits "attempting to copy, move, or remove Licensed Fonts from … the locations or folders on your Computer where we have installed such Licensed Fonts" and "sharing access to Desktop Fonts" ([Adobe Fonts Product Specific Terms 3.4(E)(7), (9)][ADOBE]) | **Not permitted.** Synced Adobe fonts must not be picked out of their folder and uploaded. |
| **Typical commercial desktop EULA** (Monotype Single User) | Licence "only in a Licensed Unit … only for your Personal or Internal Business Use" (§2). Basic Licensed Unit = "one (1) Workstation connected to no more than one (1) printer with a non-volatile memory" (§13). "You may not copy the Font Software, except as expressly provided" and "agree not to … convert" it (§9). One backup copy (§8). No install on a server "unless all Workstations that can access such server are part of a Licensed Unit" (§4). Static images of text are allowed if they don't stand in for the font (§3). "Font Software shall include all bitmap representations … created by or derived from the Font Software" (§13) ([Monotype EULA][MONO]) | **Probably OK on one licensed workstation, as a font installed there**, if the browser on that computer counts as part of the Workstation (interpretation). Each additional phone, tablet or PC is another Workstation and needs licence seats. The §13 "bitmap representations" wording could, read literally, cover the rasterised label. §3 (static images) and the general print grant suggest output is intended to be allowed, but this is **unclear**. Storing on the ESP32 would trigger §4. |
| **Webfont licences** (e.g. Monotype/Adobe web use) | Self-hosting forbidden; web use only through the vendor's service ([Monotype Fonts EULA, Create + Pitch §2.B.vii][MONOPLAT]; [Adobe Fonts 3.1(B), 3.4(E)(1)][ADOBE]) | A webfont licence is for publishing a website and is generally the wrong licence type for this use. Users should rely on a desktop licence. |

**OpenType `fsType` is about document embedding, not this use.** The field "indicates font embedding licensing rights", e.g. `2` Restricted, `4` Preview & Print, `8` Editable. It is aimed at "applications that implement support for font embedding" in documents ([OpenType OS/2 `fsType`][FSTYPE]). Microsoft states that embedding permissions "relate to embedding fonts in documents only, not … in games, apps and devices" ([MS FAQ][MSFAQ]). The designer could *show* the `fsType` value as a hint, but the value neither grants nor denies the right to install the font in a browser.

**Takeaways for the product:**

1. The project redistributes nothing, so bundling is no longer the project's problem. Responsibility moves to the user, who should be told so in plain words at upload time ("Upload only fonts whose licence lets you install them on this device").
2. Keep fonts strictly per browser. **No upload to the ESP32, no export/import of fonts, no sharing via the device.** Each of these would make the project a distribution channel, or the ESP32 a font server, and hit Monotype §4 / §7 ("may not … give, lend, or further distribute") and the Microsoft "other computers or servers" clause.
3. Keep the bundled OFL fonts as the guaranteed default. Upload is an advanced option.

## 5. Product and robustness concerns

### Parsing security

- OTS "parses and serializes OpenType files (OTF, TTF) and WOFF and WOFF2 font files, validating them and sanitizing them as it goes", and "is integrated into Chromium and Firefox". Its stated reason is that system font renderers should not be "on the front line" ([OTS README][OTS]).
- Chromium: `DecodeWebFont` runs every web font, including `FontFace` binary data, through `BlinkOTSContext::Process`, with WOFF2 decoded first ([web_font_decoder.cc L74, L190–250, L262–300][CR_WFD]).
- Firefox: `gfxUserFontEntry::SanitizeOpenTypeData` "Call[s] the OTS library to sanitize an sfnt before attempting to use it" and discards the font if OTS fails ([gfxUserFontSet.cpp L194–218][GECKO_UFS]).
- WebKit is not named in the OTS README. How Safari validates web fonts was **not verified** here.
- **For the designer:** malformed or malicious files are the browser's problem. They surface as `face.loaded` rejecting with `SyntaxError` ([CSSFL][CSSFL]), which the UI should show as "This file is not a usable font". OTS can also *drop* tables (for example unknown or unusable ones), so a font may load with fewer features than on the desktop.

### Missing bold / italic faces

- If a family lacks a bold face, "bold faces are often synthesized by user agents … these faces must be treated as if they exist within the family. Authors can explicitly avoid this behavior by using the font-synthesis property" ([CSS Fonts 4 §2.2][CSSF4SYN]). `font-synthesis-weight: auto | none` and `font-synthesis-style: auto | none | oblique-only` both default to `auto`, meaning synthesis is allowed ([CSS Fonts 4 §2.8][CSSF4SYN]).
- The `font` shorthand, which is what `ctx.font` parses, does **not** set or reset `font-synthesis-*`. They are "cascaded independently" ([CSS Fonts 4 §2.7][CSSF4SYN]). `CanvasTextDrawingStyles` has no font-synthesis attribute ([HTML canvas IDL][HTMLFONT]). In canvas, synthesis therefore follows the UA default (`auto`), and its look and metrics depend on the UA. The CSS test suite includes a test named `synthetic-bold-does-not-widen-advances`. That suggests synthetic bold keeps advance widths, so measured widths won't grow while strokes get heavier (an inference; check on hardware at 180/300 dpi 1-bit).
- **Recommendation:** upload per face. Each upload is one `FontFace` registered with explicit `weight`/`style` descriptors, as `fonts.css` does today for the bundled faces. Then either disable the Bold/Italic toggles for faces the user hasn't supplied, or allow synthesis and label it "(simulated)". A variable font with a `wght` axis can cover all weights with one upload ([CSS Fonts 4 descriptor][CSSF4WD]).

### Naming collisions

Register each upload under an internal family name such as a fixed prefix plus a short id, never under the font's own name. Font matching looks at `@font-face`/FontFace families before installed fonts ([CSS Fonts 4 §5][CSSF4MATCH]), so a user upload named "Arimo" would shadow the bundled family, and an upload named after a system font would be confusing. Show the display name only in the UI.

### What has to change in the current code (for scoping only, no code written)

- `web/src/fonts/loadBundledFonts.ts` throws if any bundled face fails, and `main.tsx` awaits it before rendering. That rule should stay for **bundled** fonts. User fonts must load separately and must **never** block startup or throw. A failed or missing user font becomes a per-font error state in Settings.
- `web/src/design/FontFamily.ts` is a closed `const` tuple, and `web/src/persistence/draft.ts` validates `font` with `oneOf(stored.font, FONT_FAMILIES, …)`. A user-font id stored in the Draft would be reset to the default on the next load. The Draft needs to keep an unknown font id and resolve it once IndexedDB has answered, or validate against bundled fonts plus the user-font index.
- The Draft is parsed synchronously from localStorage, but IndexedDB is async. Until the user font has `status === "loaded"`, measurement and **printing** must wait or refuse. Otherwise the HTML rule "used before it is fully loaded → treated as unknown font, falling back" ([HTML `font`][HTMLFONT]) puts the wrong font on the label with no error.
- `web/src/persistence/SafeStorage.ts` swallows write failures on purpose. A font store needs to report `QuotaExceededError` to the user instead ("not enough space in this browser"), because `estimate()` isn't available to check beforehand (§2).
- `web/src/settings/FontLicence.tsx` shows the bundled OFL texts. User fonts need no licence display (nothing is redistributed), but the upload dialog should carry the notice from §4.

### When the stored font disappears

- Causes: Safari's 7-day ITP purge ([WKTP][WKTP]), best-effort eviction under storage pressure ([Storage Standard §7.1][STORAGE]), the user clearing site data, a different origin (hostname/IP), or a different device.
- Behaviour to design for: the Draft keeps its text and formatting, and the font picker shows "Your font *X* is no longer in this browser – upload it again or pick another". Printing stays blocked until the user decides, and the label never silently switches to Arimo.
- iOS: Home Screen web apps are exempt from the 7-day purge ([WKTP][WKTP]). Whether an `http://` bookmark added to the Home Screen counts as a "home screen web application" for that exemption was **not verified**.

---

## 6. Open questions and risks

1. **Safari 7-day purge in practice.** Someone who prints labels once a month on an iPhone will usually have to re-upload. Measure on a real device, and check whether the Home Screen exemption applies to an HTTP bookmark.
2. **Safari web-font validation.** Not checked (WebKit isn't named by OTS). Test a few TTF/OTF/WOFF2 files, including a CFF2 variable font, in iOS Safari.
3. **TTC/OTC.** Firefox rejects them and Chromium's behaviour is unspecified. Reject `ttcf` by magic bytes in the UI and tell the user to extract a single face. Check how macOS users get single files from system `.ttc` fonts. For Apple's own fonts this is a licensing question too (§4).
4. **Synthetic bold/italic quality at 1-bit.** UA-dependent. Compare on hardware against a real bold face before offering synthesis.
5. **Licence interpretation.** Several cells in §4 are marked unclear, in particular same-PC uploads of Windows fonts and the Monotype §13 bitmap wording. If the feature ships, its notice should *inform*, not advise, and the project should not list or recommend specific commercial fonts.
6. **Storage quota without `estimate()`.** Firefox's group limit and Safari's limits are generous for Latin fonts. Large CJK fonts could still hit limits on small devices, and the only signal is a failed write.
7. **Moving rendering into a Worker later.** Fonts would then have to be added to the worker's `FontFaceSet` as well ([HTML canvas font source][HTMLFONT]).
8. **HTTPS would unlock `persist()`, OPFS, Cache API and Local Font Access**, but an ESP32 on a home LAN cannot get a publicly trusted certificate for `dymo.local` (see the [feasibility note risk 5][FEAS]). This note assumes plain HTTP stays.

## 7. Sources

[CSSFL]: https://drafts.csswg.org/css-font-loading/
[HTMLFONT]: https://html.spec.whatwg.org/multipage/canvas.html#dom-context-2d-font
[WEBSTORAGE]: https://html.spec.whatwg.org/multipage/webstorage.html#the-storage-interface
[ORIGIN]: https://html.spec.whatwg.org/multipage/browsers.html#concept-origin-tuple
[SECCTX]: https://w3c.github.io/webappsec-secure-contexts/#is-origin-trustworthy
[FILEAPI]: https://w3c.github.io/FileAPI/#blob-section
[IDB]: https://w3c.github.io/IndexedDB/
[STORAGE]: https://storage.spec.whatwg.org/
[SW]: https://w3c.github.io/ServiceWorker/#self-caches
[LFA]: https://wicg.github.io/local-font-access/
[CSSF4FMT]: https://drafts.csswg.org/css-fonts-4/#font-format-definitions
[CSSF4WD]: https://drafts.csswg.org/css-fonts-4/#descdef-font-face-font-weight
[CSSF4SYN]: https://drafts.csswg.org/css-fonts-4/#font-synthesis
[CSSF4MATCH]: https://drafts.csswg.org/css-fonts-4/#font-matching-algorithm
[WOFF2]: https://www.w3.org/TR/WOFF2/
[FSTYPE]: https://learn.microsoft.com/en-us/typography/opentype/spec/os2#fstype
[B64]: https://www.rfc-editor.org/rfc/rfc4648#section-4
[MDNSC]: https://developer.mozilla.org/en-US/docs/Web/Security/Secure_Contexts/features_restricted_to_secure_contexts
[MDNFF]: https://developer.mozilla.org/en-US/docs/Web/API/FontFace/FontFace
[MDNQ]: https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria
[MDNCACHE]: https://developer.mozilla.org/en-US/docs/Web/API/CacheStorage
[MDNOPFS]: https://developer.mozilla.org/en-US/docs/Web/API/StorageManager/getDirectory
[MDNLFA]: https://developer.mozilla.org/en-US/docs/Web/API/Window/queryLocalFonts
[BCDWIN]: https://github.com/mdn/browser-compat-data/blob/main/api/Window.json
[BCDFF]: https://github.com/mdn/browser-compat-data/blob/main/api/FontFace.json
[WKTP]: https://webkit.org/tracking-prevention/
[FX119]: https://www.firefox.com/en-US/firefox/119.0/releasenotes/
[BZ1736005]: https://bugzilla.mozilla.org/show_bug.cgi?id=1736005
[OTS]: https://github.com/khaledhosny/ots/blob/c5d249ce90ab0aa3e76eb0dfad28746f407201d0/README.md
[OTSH]: https://github.com/khaledhosny/ots/blob/c5d249ce90ab0aa3e76eb0dfad28746f407201d0/include/opentype-sanitiser.h#L191-L194
[CR_WFD]: https://chromium.googlesource.com/chromium/src/+/31192a4dd8412a3cb66e5bedd95b187a6c7a1d5a/third_party/blink/renderer/platform/fonts/web_font_decoder.cc
[GECKO_FU]: https://github.com/mozilla/gecko-dev/blob/5836a062726f715fda621338a17b51aff30d0a8c/gfx/thebes/gfxFontUtils.cpp#L1012-L1049
[GECKO_UFS]: https://github.com/mozilla/gecko-dev/blob/5836a062726f715fda621338a17b51aff30d0a8c/gfx/thebes/gfxUserFontSet.cpp#L194-L218
[GECKO_OTSU]: https://github.com/mozilla/gecko-dev/blob/5836a062726f715fda621338a17b51aff30d0a8c/gfx/thebes/gfxOTSUtils.h#L156-L174
[OFL]: https://openfontlicense.org/open-font-license-official-text/
[APACHE]: https://www.apache.org/licenses/LICENSE-2.0
[MSFAQ]: https://learn.microsoft.com/en-us/typography/fonts/font-faq
[APPLESLA]: https://www.apple.com/legal/sla/docs/macOSSequoia.pdf
[ADOBE]: https://wwwimages2.adobe.com/content/dam/cc/en/legal/servicetou/Adobe-Fonts-Product-Specific-Terms-en_US-20241007.pdf
[MONO]: https://hello.monotype.com/rs/800-DWE-978/images/End%20User%20License%20Agreement.pdf
[MONOPLAT]: https://www.monotype.com/legal/eula
[FEAS]: 2026-11-25-esp32-dymo-450-duo-feasibility.md

- Specs: [CSS Font Loading 3][CSSFL] · [HTML canvas `font`][HTMLFONT] · [HTML Web Storage][WEBSTORAGE] · [HTML origin][ORIGIN] · [Secure Contexts][SECCTX] · [File API][FILEAPI] · [IndexedDB 3.0][IDB] · [Storage Standard][STORAGE] · [Service Workers][SW] · [Local Font Access (WICG)][LFA] · [CSS Fonts 4][CSSF4MATCH] · [WOFF 2.0 REC][WOFF2] · [OpenType OS/2 fsType][FSTYPE] · [RFC 4648][B64]
- MDN / compat data: [secure-context features][MDNSC] · [FontFace()][MDNFF] · [storage quotas][MDNQ] · [CacheStorage][MDNCACHE] · [getDirectory][MDNOPFS] · [queryLocalFonts][MDNLFA] · [BCD Window][BCDWIN] · [BCD FontFace][BCDFF]
- Vendors: [WebKit tracking prevention][WKTP] · [Firefox 119 notes][FX119] · [Mozilla bug 1736005][BZ1736005] · [OTS README][OTS] · [OTS header][OTSH] · [Chromium web_font_decoder.cc][CR_WFD] · [Gecko gfxFontUtils.cpp][GECKO_FU] · [Gecko gfxUserFontSet.cpp][GECKO_UFS] · [Gecko gfxOTSUtils.h][GECKO_OTSU]
- Licences: [SIL OFL 1.1][OFL] · [Apache 2.0][APACHE] · [Microsoft font redistribution FAQ][MSFAQ] · [macOS Sequoia SLA][APPLESLA] · [Adobe Fonts Product Specific Terms (2024-10-07)][ADOBE] · [Monotype single-user font EULA][MONO] · [Monotype Fonts platform EULA][MONOPLAT]

Line numbers refer to the pinned commits: Chromium `31192a4`, gecko-dev `5836a06`, OTS `c5d249c`. Licence texts were read on 2026-12-04.
