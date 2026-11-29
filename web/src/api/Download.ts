/** A file the device sends for saving, named by its `Content-Disposition`. */
export interface Download {
  readonly fileName: string;
  readonly bytes: Blob;
}
