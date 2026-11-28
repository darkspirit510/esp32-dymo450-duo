/** Signal bars, 1 to 4, from an RSSI in dBm: the same steps as the Setup portal's scan list. */
export function signalBars(rssi: number): 1 | 2 | 3 | 4 {
  if (rssi >= -60) {
    return 4;
  }
  if (rssi >= -70) {
    return 3;
  }
  if (rssi >= -80) {
    return 2;
  }
  return 1;
}

/** `DYMO-Setup-XXXX`, XXXX being the last two MAC bytes, as the device names its Setup mode network. */
export function setupNetworkName(mac: string): string {
  const bytes = mac.split(':');
  return `DYMO-Setup-${bytes.slice(-2).join('').toUpperCase()}`;
}
