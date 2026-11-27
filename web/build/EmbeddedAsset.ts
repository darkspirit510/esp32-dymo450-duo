/** One row of the firmware asset table. */
export interface EmbeddedAsset {
  urlPath: string;
  mime: string;
  encoding: 'gzip' | 'identity';
  etag: string;
  immutable: boolean;
  /** The bytes as stored and sent, gzipped when `encoding` is `gzip`. */
  body: Uint8Array;
}
