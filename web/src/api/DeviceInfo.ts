/** The `GET /api/device` reply: device info and Device settings. */
export interface DeviceInfo {
  readonly version: string;
  readonly hostname: string;
  readonly ip: string;
  readonly ssid: string;
  readonly rssi: number;
  readonly mac: string;
  readonly ntp: { readonly configured: string; readonly inUse: string; readonly lastSyncAgoS: number | null };
  /** Last printed Media; each field is absent when nothing was recorded. */
  readonly lastMedia: {
    readonly label?: string;
    readonly tape?: { readonly media: string; readonly tapeType: number };
    readonly latest?: 'label' | 'tape';
  };
}
