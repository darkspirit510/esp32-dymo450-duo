/**
 * How this device's last Print job ended, shown until it is dismissed: ✓ Printed (briefly), the grey
 * Cancelled banner, or the red failure banner with Retry.
 */
export type PrintOutcome =
  | { readonly kind: 'printed' }
  | { readonly kind: 'cancelled'; readonly copiesSent: number; readonly copies: number }
  | { readonly kind: 'failed'; readonly code: string; readonly copiesSent: number; readonly copies: number };
