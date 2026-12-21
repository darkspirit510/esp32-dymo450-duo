# QR encoder for a 150 KB budget

Date: 2026-12-21
Question (#90, part of #89): Which QR encoder should the web app bundle for the Barcode Element? The QR data is a link the user pastes. Compare candidates on gzip size inside the 150 KB budget, licence, error-correction levels, UTF-8 byte mode, automatic version choice, output as a plain boolean module matrix (no DOM or canvas), maintenance, types and ESM, and whether the same library could later cover 1D symbologies (Code 128, EAN-13) behind one Barcode interface.

## TL;DR verdict

**Bundle [`uqr`][UQR-NPM] 0.1.3 (MIT). It adds about 3.8 KB gzip to the app chunk, 2.5 % of the budget. Wrap it in our own Barcode encoder interface, so the library can be swapped later.**

- **Budget headroom is large.** The current build is 43,788 B gzip (42.8 KiB) of JS + CSS + HTML against the 150 KiB limit, so 107 KiB is left (measured with `scripts/build-web`, §1).
- **Every candidate fits.** Measured gzip sizes range from 2.1 KB (`lean-qr/nano`) to 9.6 KB (`qrcode`). Size is not what decides this (§2).
- **Why `uqr`.** `encode(text, { ecc: 'M', border: 0 })` returns `{ version, size, data: boolean[][] }`, exactly the matrix the renderer needs to draw whole dots, with nothing to adapt. The algorithm is Project Nayuki's reference QR generator, MIT ([uqr LICENSE][UQR-LIC]; [Nayuki README][NAYUKI]). It encodes text as a single UTF-8 byte segment with no ECI header, which every decoder we tried reads. It is ESM-first, ships `.d.ts` types and declares `"sideEffects": false`, so its SVG/ANSI renderers tree-shake away.
- **Runner-up: [`lean-qr`][LEANQR-NPM] 2.7.4 (MIT), 3.7 KB.** It is the most actively maintained (pushed 2026-12-20) and slightly smaller. Its default auto mode mixes segments and adds an ECI for UTF-8. That is ISO-correct, but jsQR misread it in our test (§3), so it would need `mode.utf8(text)`. It also returns a `get(x, y)` bitmap rather than a matrix. It is a single-maintainer project (64 stars). Pick it if `uqr` ever stalls badly.
- **Risk with `uqr`:** it is still 0.1.x and has had one release since 2023 (0.1.3, 2026-04-03). Because it is a small port of a reference implementation, it is unlikely to need changes. The fallback is to vendor Nayuki's single-file `qrcodegen.ts` (MIT, same algorithm, about 4.0 KB gzip).
- **1D symbologies: no QR candidate covers them.** The only "one library" option, `bwip-js`, costs **57 KB gzip for QR alone** (65 KB with Code 128 + EAN-13). That is over a third of the budget, so it is rejected. When 1D lands, add a separate encoder behind the same Barcode interface: a small in-house Code 128 / EAN-13 encoder, or JsBarcode's encoder classes (5.6 KB gzip, §4).

---

## 1. How the budget is computed, and the current headroom

- `web/build/asset-table.ts` defines `APP_GZIP_BUDGET = 150 * KB` (KB = 1024) and `EMBEDDED_BUDGET = 512 * KB`. `budgetViolations()` sums the gzip size (level 9, `zlib.gzipSync`) of every embedded `.html`, `.js` and `.css` file. Fonts (`.woff2`) count only toward the 512 KB total. `web/build/firmware-assets-plugin.ts` runs this after `vite build` and fails the build on a violation.
- `scripts/build-web` ran on 2026-12-21 on `main` at b6f06d9 (Node major version matched `web/.nvmrc`). Gzip -9 of `web/dist`:

| File | gzip bytes |
|---|---:|
| `index.html` | 283 |
| `assets/index-*.js` | 38,572 |
| `assets/index-*.css` | 4,933 |
| **Total** | **43,788 (42.8 KiB)** |

- **Headroom: about 107 KiB.** A QR encoder costs between 2 % and 7 % of the budget, whichever we pick.

## 2. Comparison

Method: each library was installed from npm into a scratch directory outside the repo. A tiny entry per library turns a string into a `boolean[][]` at ECC level M with an automatic version. esbuild bundled and minified it (ESM, browser, es2022), and it was gzipped at level 9 like `asset-table.ts`. "Marginal" is the gzip growth when the bundle is appended to the current app chunk, which is closer to the real cost. Every output was decoded with **jsQR 1.4** and **ZXing (`@zxing/library` 0.23)** for three dummy links: a short ASCII link, a link with `äöüß€`, and a 100-character link.

| Library (version) | Licence | Standalone gzip | Marginal gzip | Matrix output | ECC L/M/Q/H | UTF-8 byte | Auto version | ESM / types | Last release | Decode check |
|---|---|---:|---:|---|---|---|---|---|---|---|
| **[uqr][UQR-REPO] 0.1.3** | MIT | 3,882 B | **3,793 B** | `data: boolean[][]` | yes (default **L**) | yes, one segment, no ECI | yes (min/max version) | ESM-only, `.d.ts`, `sideEffects:false` | 2026-04-03 | all ok |
| [lean-qr][LEANQR-REPO] 2.7.4 | MIT | 3,690 B | 3,665 B | `get(x, y)`, `size` | yes (`minCorrectionLevel`, may raise it) | yes, with ECI 26; auto mode mixes segments | yes | ESM + CJS, `.d.ts` | 2026-09-07 | auto mode: jsQR **failed** on the UTF-8 link, ZXing ok; `mode.utf8()`: all ok |
| lean-qr/nano 2.7.4 | MIT | 2,125 B | 2,118 B | `get(x, y)` | yes | yes | yes (no max version, no mask option) | ESM, `.d.ts` | 2026-09-07 | all ok |
| [nayuki-qr-code-generator][NAYUKI-NPM] 1.8.0 (third-party repackage of [Nayuki][NAYUKI]) | MIT | 4,103 B | 4,044 B | `getModule(x, y)` | yes | yes | yes | ESM, `.d.ts` | 2022-05-04 | all ok |
| [qrcode-generator][QRGEN-REPO] 2.0.4 | MIT | 7,659 B | 7,639 B | `isDark(r, c)` | yes | **only if you override `qrcode.stringToBytes`** (default is Latin-1) | yes (`typeNumber 0`) | ESM + CJS, `.d.ts` | 2025-08-07 | all ok |
| [qrcode][QRCODE-REPO] 1.5.4 (`lib/core` only) | MIT | 8,027 B | 7,943 B | `modules.get(r, c)` | yes | yes (`TextEncoder`) | yes | CJS only, types via `@types/qrcode` | 2024-08-05 | all ok |
| qrcode 1.5.4 (browser entry) | MIT | 9,636 B | 9,524 B | same | yes | yes | yes | CJS only | 2024-08-05 | all ok |
| [qrcode-svg][QRSVG-REPO] 1.1.0 | MIT | 6,735 B | 6,673 B | `qrcode.modules` | yes | **adds a UTF-8 BOM** to non-ASCII data | yes, but picked a larger version (33 vs 29) | CJS, no types | 2022-06-25 | jsQR returned the BOM in the text |

Notes per row:

- **uqr.** API from `dist/index.d.ts`: `encode(data, { ecc, maskPattern, boostEcc, minVersion, maxVersion, border, invert })`. The result also carries `types` (finder, timing, alignment, data), which is handy if finder patterns should ever be drawn differently from data dots. Pass `ecc: 'M'` and `border: 0` explicitly, because the defaults are `'L'` and a 1-module border. UTF-8 comes from `encodeURI()` in `toUtf8ByteArray`, so a lone surrogate in the input throws a `URIError`. The Element should catch it and show an "invalid link" state. Repo `unjs/uqr`, 812 stars, not archived ([UQR-REPO]).
- **lean-qr.** It explicitly targets size ("less than 4kB compressed") and offers a nano build ([README][LEANQR-REPO]). The full build has `toCanvas`/`toDataURL` helpers that touch `document` only when called, so `get()` needs no DOM. The jsQR failure with the default auto mode is a reader quirk with mixed segments plus ECI, not an encoder bug (ZXing decoded it). Still, phone camera apps differ, and a plain byte segment is the safest choice for a label that strangers scan.
- **nayuki.** The upstream project ships source files to copy, not an npm package. The npm package is a 2022 repackage by a third party (0 stars). If we ever vendor it, copy `typescript-javascript/qrcodegen.ts` from [upstream][NAYUKI] and keep its MIT notice.
- **qrcode-generator 2.0.** The ESM build dropped `stringToBytesFuncs`. The UTF-8 helper sits in `dist/qrcode_UTF8.mjs`, which the package `exports` map does not expose. The README only says to overwrite `qrcode.stringToBytes` "to encode using a multibyte charset". Twice the size of uqr for the same result.
- **qrcode (node-qrcode).** Popular (8.2k stars) but CJS-only, with types from DefinitelyTyped and no push since 2024-08. More than twice the size.
- **qrcode-svg.** It prepends a BOM (`239, 187, 191`) whenever the UTF-8 byte length differs from the string length, so a scanned link would start with an invisible character. Rejected.

Licences: every candidate is MIT, the same as this repo (`LICENSE`). MIT only asks us to keep the copyright and permission notice. uqr's `dist` files carry no licence comment, so a minified bundle will not contain it by itself. Keep the notice with the shipped web app, for example in a third-party notices file. uqr's LICENSE names both "Project Nayuki" and Anthony Fu ([UQR-LIC]).

## 3. Correctness check details

- All encoders chose version 3 (29 × 29) for the two short links and version 6 (41 × 41) for the 100-character link at level M. The exception was qrcode-svg (33 × 33), whose own version picking is coarser.
- ZXing reported error-correction level M for every output, so `lean-qr`'s "may raise the level" did not trigger at these lengths.
- Matrices were rendered at 4 px per module with a 4-module quiet zone for jsQR, and passed straight to ZXing's `Decoder.decodeBitMatrix`.
- These checks are a scratch harness, not repo code. The real implementation should get a unit test that decodes the generated matrix (TDD), with a decoder as a devDependency only.

## 4. 1D symbologies later (Code 128, EAN-13)

- **None of the QR candidates encode 1D barcodes.** uqr, lean-qr, Nayuki, qrcode-generator, qrcode and qrcode-svg are QR-only (package READMEs and source).
- **[bwip-js][BWIP-REPO] 4.11.4 (MIT)** covers QR and every 1D symbology, with named, tree-shakeable ESM exports. Measured: `qrcode` alone is **57,431 B gzip**, and `qrcode + code128 + ean13` is **65,282 B gzip**. Its `raw()` call returns module data but "links to all BWIPP encoders". At 38–44 % of the budget, it is rejected.
- **[JsBarcode][JSBARCODE-REPO] 3.12.3 (MIT)** has encoder classes (`CODE128`, `EAN13`) whose `encode()` returns a `"1010…"` bar string with no DOM. Measured `CODE128 + EAN13`: **5,593 B gzip**. They are CJS files under `bin/barcodes/` and not a documented API, so a deep import could break in any release.
- **Recommendation for the model.** Define `Barcode` as one Element kind with a `symbology` field (as #89 says), and one encoder seam that returns modules (`boolean[][]` for 2D, and a single row for 1D). The QR implementation wraps `uqr`. A later 1D implementation can be in-house (Code 128 and EAN-13 are a pattern table plus a checksum; size not measured here) or wrap JsBarcode's encoders. The Element and renderer never see which library sits behind the seam.

## Sources

- Budget: `web/build/asset-table.ts`, `web/build/firmware-assets-plugin.ts`, `scripts/build-web` (this repo).
- Package metadata, versions, licences and release dates: npm registry (`npm view <pkg> time`, installed `package.json` and `LICENSE` files, 2026-12-21). Repo activity, licence and archive state: GitHub REST API (`gh api repos/<owner>/<repo>`, 2026-12-21).
- Decoders used for verification: https://github.com/cozmo/jsQR, https://github.com/zxing-js/library

[UQR-NPM]: https://www.npmjs.com/package/uqr
[UQR-REPO]: https://github.com/unjs/uqr
[UQR-LIC]: https://github.com/unjs/uqr/blob/main/LICENSE
[LEANQR-NPM]: https://www.npmjs.com/package/lean-qr
[LEANQR-REPO]: https://github.com/davidje13/lean-qr
[NAYUKI]: https://github.com/nayuki/QR-Code-generator
[NAYUKI-NPM]: https://www.npmjs.com/package/nayuki-qr-code-generator
[QRGEN-REPO]: https://github.com/kazuhikoarase/qrcode-generator
[QRCODE-REPO]: https://github.com/soldair/node-qrcode
[QRSVG-REPO]: https://github.com/papnkukn/qrcode-svg
[BWIP-REPO]: https://github.com/metafloor/bwip-js
[JSBARCODE-REPO]: https://github.com/lindell/JsBarcode
