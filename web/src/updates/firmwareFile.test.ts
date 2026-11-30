import { describe, expect, it } from 'vitest';
import { firmwareVersion, needsConfirmation, versionCount } from './firmwareFile.ts';

/** The start of an app image as esptool writes it: image header, segment header, then the app descriptor. */
function appImage(version: string, project = 'dymo450duo'): Uint8Array {
  const bytes = new Uint8Array(4096);
  bytes[0] = 0xe9;
  bytes.set([0x32, 0x54, 0xcd, 0xab], 32);
  bytes.set(new TextEncoder().encode(version), 32 + 16);
  bytes.set(new TextEncoder().encode(project), 32 + 48);
  return bytes;
}

describe('firmwareVersion', () => {
  it('reads the Version from the app descriptor', () => {
    expect(firmwareVersion(appImage('150-gdef5678'))).toBe('150-gdef5678');
  });

  it('knows no Version for full-flash.bin, another file or a short one', () => {
    const bootloader = appImage('150-gdef5678');
    bootloader.set([0x50, 0, 0, 0], 32);

    expect(firmwareVersion(bootloader)).toBeNull();
    expect(firmwareVersion(new TextEncoder().encode('{"not":"firmware"}'))).toBeNull();
    expect(firmwareVersion(appImage('150-gdef5678').slice(0, 100))).toBeNull();
  });
});

describe('versionCount', () => {
  it('is the number before the hash', () => {
    expect(versionCount('142-gabc1234')).toBe(142);
    expect(versionCount('142-gabc1234-dirty')).toBe(142);
    expect(versionCount('gabc1234')).toBeNull();
  });
});

describe('needsConfirmation', () => {
  it('asks before installing an older or the same Version', () => {
    expect(needsConfirmation('141-g1111111', '142-gabc1234')).toBe(true);
    expect(needsConfirmation('142-g2222222', '142-gabc1234')).toBe(true);
  });

  it('installs a newer Version, or a file it cannot read, without asking', () => {
    expect(needsConfirmation('143-g3333333', '142-gabc1234')).toBe(false);
    // The device refuses a file that is no firmware; there is nothing to confirm.
    expect(needsConfirmation(null, '142-gabc1234')).toBe(false);
  });
});
