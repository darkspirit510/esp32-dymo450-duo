/** What the "Updating, don't power off" overlay shows: this page's upload, the device's download and check, or the restart. */
export type UpdatePhase =
  | { readonly kind: 'uploading' | 'downloading' | 'verifying'; readonly done: number; readonly total: number }
  | { readonly kind: 'restarting' };
