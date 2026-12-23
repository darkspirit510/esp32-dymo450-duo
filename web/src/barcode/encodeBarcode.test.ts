import { describe, expect, it } from 'vitest';
import { decodeMatrix } from '../testing/decodeMatrix.ts';
import { encodeBarcode } from './encodeBarcode.ts';

describe('encodeBarcode', () => {
  it.each(['https://example.com', 'Größe 5 € – ÄÖÜ', '0123456789', 'x'])('encodes %j so it scans back', (data) => {
    const matrix = encodeBarcode('qr', data, { errorCorrection: 'M' });

    expect(matrix).not.toBeNull();
    expect(decodeMatrix(matrix!)).toBe(data);
  });

  it('gives a square matrix of 17 + 4 × version modules', () => {
    const matrix = encodeBarcode('qr', 'https://example.com', { errorCorrection: 'M' })!;

    expect(matrix.version).toBe(2);
    expect(matrix.size).toBe(25);
    expect(matrix.modules).toHaveLength(25);
    expect(matrix.modules.every((row) => row.length === 25)).toBe(true);
  });

  it('picks a larger version for stronger error correction', () => {
    const data = 'https://example.com/some/longer/path?with=query';
    const low = encodeBarcode('qr', data, { errorCorrection: 'L' })!;
    const high = encodeBarcode('qr', data, { errorCorrection: 'H' })!;

    expect(high.version).toBeGreaterThan(low.version);
    expect(decodeMatrix(low)).toBe(data);
    expect(decodeMatrix(high)).toBe(data);
  });

  it('encodes in byte mode, so digits take as much room as letters', () => {
    // 20 digits fit version 1 at M in numeric mode; as 20 bytes they need version 2.
    const digits = encodeBarcode('qr', '01234567890123456789', { errorCorrection: 'M' })!;

    expect(digits.version).toBe(2);
    expect(decodeMatrix(digits)).toBe('01234567890123456789');
  });

  it('keeps 152 bytes in version 8 at M', () => {
    const data = 'a'.repeat(152);
    const matrix = encodeBarcode('qr', data, { errorCorrection: 'M' })!;

    expect(matrix.version).toBe(8);
    expect(decodeMatrix(matrix)).toBe(data);
  });

  it('gives null for data too long for any version', () => {
    expect(encodeBarcode('qr', 'a'.repeat(3000), { errorCorrection: 'L' })).toBeNull();
  });
});
