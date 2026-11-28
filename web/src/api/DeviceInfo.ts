/** The `GET /api/device` reply: device info and Device settings. */
export interface DeviceInfo {
  readonly version: string;
  readonly hostname: string;
  /** `ip`, `ssid` and `rssi` are `null` while the station isn't connected. */
  readonly ip: string | null;
  readonly ssid: string | null;
  readonly rssi: number | null;
  readonly mac: string;
  readonly ntp: { readonly configured: string; readonly inUse: string | null; readonly lastSyncAgoS: number | null };
  /** Last printed Media; each field is absent when nothing was recorded. */
  readonly lastMedia: {
    readonly label?: string;
    readonly tape?: { readonly media: string; readonly tapeType: number };
    readonly latest?: 'label' | 'tape';
  };
}
