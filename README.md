# esp32-dymo450-duo

## Design notes

### Status is read from one printer at a time

The LabelWriter 450 Duo is two printers in one box: the Label printer and the Tape printer. The ESP32 can only read the status of **one of them at a time**. Asking both in turn (`ESC A` alternating between them) makes the Tape printer's replies stall for about 10 s and lose most answers, while asking just one stays reliable (3569/3569 replies over a 1 h soak).

So the ESP32 checks only the printer that the selected Media needs, as named in the status request (`GET /api/status?printer=tape|label`). The other printer is reported as `not-checked`. When two devices ask for different printers, the ESP32 keeps checking one for at least about 5 s before it switches. The shared print state (`busy` and the current job) doesn't depend on this and is always reported for both.

This is a v1 compromise, kept for now. Revisit it if two devices regularly work on different printers at the same time.

Source: the resolutions of *Native ESP-IDF driver spike on the real printer* ([#7](https://github.com/darkspirit510/esp32-dymo450-duo/issues/7)) and *Browser to ESP32 API contract* ([#11](https://github.com/darkspirit510/esp32-dymo450-duo/issues/11)).
