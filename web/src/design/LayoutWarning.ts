/** The warnings, in the order their chips show. None of them blocks printing. */
export const WARNING_KINDS = ['text-clipped', 'small-text', 'outside', 'qr-may-not-scan', 'qr-covered', 'tape-maximum'] as const;

export type WarningKind = (typeof WARNING_KINDS)[number];

/** One warning chip: what is wrong and the Elements it is wrong with, in list order (at least one). */
export interface LayoutWarning {
  readonly kind: WarningKind;
  readonly elements: readonly string[];
}
