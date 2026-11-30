/** esp_image_header_t.magic. */
const IMAGE_MAGIC = 0xe9;
/** esp_app_desc_t follows the image header (24 bytes) and the first segment's header (8 bytes). */
const DESCRIPTOR_AT = 32;
const DESCRIPTOR_MAGIC = 0xabcd5432;
const VERSION_AT = DESCRIPTOR_AT + 16;
const TEXT_BYTES = 32;
const HEADER_BYTES = DESCRIPTOR_AT + 256;

/**
 * The Version inside a firmware file, read from its app descriptor as the device reads it; `null` if it is no
 * app image (`full-flash.bin` starts with the bootloader). The device still decides whether it takes the file.
 */
export function firmwareVersion(bytes: Uint8Array): string | null {
  if (bytes.length < HEADER_BYTES || bytes[0] !== IMAGE_MAGIC) {
    return null;
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (view.getUint32(DESCRIPTOR_AT, true) !== DESCRIPTOR_MAGIC) {
    return null;
  }
  const field = bytes.subarray(VERSION_AT, VERSION_AT + TEXT_BYTES);
  const end = field.indexOf(0);
  return new TextDecoder().decode(end === -1 ? field : field.subarray(0, end));
}

/** The `<count>` of a Version (`142-gabc1234[-dirty]`): "newer" compares only this. */
export function versionCount(version: string): number | null {
  const match = /^(\d+)(?:-|$)/.exec(version);
  return match === null ? null : Number(match[1]);
}

/** An older or the same Version replaces the running one only after a confirmation; an unreadable file is the device's to refuse. */
export function needsConfirmation(fileVersion: string | null, running: string): boolean {
  const file = fileVersion === null ? null : versionCount(fileVersion);
  const current = versionCount(running);
  return file !== null && current !== null && file <= current;
}
