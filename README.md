# esp32-dymo450-duo

Print labels on a DYMO LabelWriter 450 Duo from any browser. An ESP32-S3 board plugs into the printer's USB port, joins your Wi-Fi and serves a label designer at `http://dymo.local`. You don't need a PC, a driver or DYMO's software.

![The label designer on a laptop](docs/images/designer-desktop.png)

## Contents

- [💡 Why](#-why)
- [✨ Features](#-features)
- [🧰 What you need](#-what-you-need)
- [🚀 Getting started](#-getting-started)
- [🔄 Updates](#-updates)
- [🧻 Supported media](#-supported-media)
- [🚧 Limitations](#-limitations)
- [🔧 Development](#-development)
- [🙏 Credits](#-credits)
- [📄 License](#-license)

## 💡 Why

The LabelWriter 450 Duo ([DYMO product sheet](https://download.dymo.com/dymo/Sell%20Sheets/LW_450_Duo_Product_Sheet_US.pdf)) is two printers in one box: paper labels on one side, plastic D1 tape on the other. It only talks USB. [esp32_usb_over_ip](https://github.com/psdscsv/esp32_usb_over_ip) put it on the network and worked, but printing still needed DYMO's software, which meant a Windows VM just for labels.

This project moves the whole thing onto the ESP32. You design the label in the browser, and the ESP32 sends it to the printer directly. The printer commands come from DYMO's own technical reference and its open-source CUPS driver ([dymo-cups-drivers](https://github.com/matthiasbock/dymo-cups-drivers)).

## ✨ Features

- 🖥️ Design labels in the browser on a laptop, iPad or phone, with a live preview at real size
- 🏷️ Prints on both sides of the Duo: 5 tape widths (6–24 mm) and 7 paper label sizes
- 🔤 One text block per label, with font, size, bold/italic/underline and alignment
- 📐 Text fit: make the text as big as fits, shrink only when needed, or keep your size
- 🖼️ Add images, such as a logo or barcode, each placed and sized on the label, sharp or dithered like a photo
- 📏 Tape length set automatically from the text, or fixed
- 🎨 Works with every D1 tape colour (black on white, white on black, black on yellow, …)
- 🔢 Print up to 99 copies at once, and cancel a running job
- 🚦 Shows whether the printer is ready, out of paper or missing a cassette
- 🎯 Calibration per label size, using a test pattern you read off with a fold
- 💾 Remembers your last label and media in the browser, and the last-used media on the device
- 🌍 English and German, switchable in Settings
- 📶 Wi-Fi setup from your phone: no passwords in the firmware
- 🔄 Updates itself from GitHub releases, and goes back to the old version if an update fails
- 🩺 Built-in diagnostics: device log, job history and log download

<img src="docs/images/designer-phone.png" alt="The label designer on a phone" width="280">

## 🧰 What you need

- A **DYMO LabelWriter 450 Duo**
- An **ESP32-S3 board with 16 MB flash and 8 MB PSRAM** (N16R8), tested with an ESP32-S3-WROOM-1 dev board with two USB ports[^vbus]
- A **USB-OTG cable** from the board's native USB port to the printer's USB-B socket
- A **second USB cable** into the board's UART port, for power and the first flash
- A 2.4 GHz Wi-Fi network
- Optional: a case, e.g. [this one on MakerWorld](https://makerworld.com/en/models/1456361-esp32-s3-wroom-case?from=search#profileId-3979002), choosing *N16R8 modified with outside screw holes*

[^vbus]: The printer only connects if the board's native USB port supplies 5 V. On many ESP32-S3 dev boards you have to bridge a solder jumper first, usually labelled `USB-OTG` or `IN-OUT`. Check your board's documentation.

## 🚀 Getting started

1. **Flash the firmware once.** Download `full-flash.bin` from the [latest release](https://github.com/darkspirit510/esp32-dymo450-duo/releases/latest), plug the board's UART port into your computer, and run:

   ```sh
   pip install esptool
   esptool.py --chip esp32s3 write_flash 0x0 full-flash.bin
   ```

2. **Connect the printer** to the board's native USB port and switch it on.
3. **Set up Wi-Fi.** The board opens a Wi-Fi network called `DYMO-Setup-XXXX`. Join it with your phone, pick your network and enter its password.
4. **Open the designer** at [`http://dymo.local`](http://dymo.local), or the IP address shown on the setup page.
5. **Print.** Pick the tape or label size you've loaded, type your text and press Print.

If labels come out slightly off-centre, open Settings → Printer calibration and print a test pattern.

To move the device to another Wi-Fi network, use Settings → Device → Forget Wi-Fi, or hold the board's BOOT button for 5 seconds. It then opens the setup network again.

## 🔄 Updates

Settings → Updates shows when a new release is out and installs it with one tap. You can also upload a `firmware.bin` yourself. If the new version doesn't start properly, the device goes back to the previous one on its own.

## 🧻 Supported media

Any colour of a tape width works; set the loaded colours under Tape type. The app shows names and sizes, so the DYMO product numbers are listed here.

| Name | Size | DYMO product numbers |
|---|---|---|
| 6 mm tape | 6 mm | D1 436xx, e.g. 43613 (black on white) |
| 9 mm tape | 9 mm | D1 409xx, e.g. 40913 (black on white) |
| 12 mm tape | 12 mm | D1 45010–45021 (one per colour) |
| 19 mm tape | 19 mm | D1 458xx, e.g. 45803 (black on white) |
| 24 mm tape | 24 mm | D1 537xx, e.g. 53713 (black on white) |
| Address | 28 × 89 mm | 99010 |
| Large address | 36 × 89 mm | 99012 (EU S0722400) |
| Return address | 25 × 54 mm | 11352 (EU S0722520) |
| Shipping | 54 × 101 mm | 99014 |
| Large shipping | 59 × 102 mm | 30256 |
| Lever arch | 59 × 190 mm | 99019 |
| Appointment card | 51 × 89 mm | 30374 (EU S0929100), non-adhesive |

Missing a size? Open an issue with the product number.

## 🚧 Limitations

> [!WARNING]
> **There is no login.** Anyone on your network can print and install firmware. Use it on a home network you trust, never on a public or shared one. ([#26](https://github.com/darkspirit510/esp32-dymo450-duo/issues/26) tracks adding a login.)

- One text block per label. No generated barcodes or QR codes, dates or several text boxes.
- Landscape only, and sizes in cm and mm only.
- The printer can't tell which tape or label is loaded, so you pick it yourself.
- The status shows only the printer you're using right now; the other side shows "not checked".
- Plain HTTP only, so it can't be installed as an app. A home-screen bookmark works.
- Tested on one board and one printer. The LabelWriter 450 (without Duo) and other DYMO models aren't supported.

## 🔧 Development

Building from source, scripts, tests, releases and design notes are in [docs/development.md](docs/development.md). The full design is in the [v1 spec](docs/v1-spec.md), and the words it uses are defined in the [glossary](GLOSSARY.md).

## 🙏 Credits

- [esp32_usb_over_ip](https://github.com/psdscsv/esp32_usb_over_ip): proved that an ESP32-S3 can drive the 450 Duo, and started this project
- DYMO's [LabelWriter 450 Series Technical Reference](https://download.dymo.com/dymo/technical-data-sheets/LW%20450%20Series%20Technical%20Reference.pdf) and its CUPS driver, mirrored at [matthiasbock/dymo-cups-drivers](https://github.com/matthiasbock/dymo-cups-drivers): printer commands and paper sizes
- [labelle](https://github.com/labelle-org/labelle), [thermal-label](https://github.com/thermal-label/labelwriter) and [nerdig.es](https://nerdig.es/labelwriter-im-netz-teil1/): notes on the Duo's two USB interfaces and the D1 tape
- [Arimo](https://github.com/googlefonts/arimo) and [Archivo Narrow](https://github.com/Omnibus-Type/ArchivoNarrow): the bundled fonts
- Built on [ESP-IDF](https://github.com/espressif/esp-idf) and [Preact](https://preactjs.com/)

## 📄 License

[MIT](LICENSE). The bundled fonts in [`web/src/fonts/`](web/src/fonts/) are under the SIL Open Font License 1.1; see each family's `OFL.txt`.

---

Built for fun with Claude 🤖❤️ A hobby project with no warranty: use it at your own risk.

Not affiliated with or endorsed by DYMO or Newell Brands. DYMO and LabelWriter are their trademarks.
