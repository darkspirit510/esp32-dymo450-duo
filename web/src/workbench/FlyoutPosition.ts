/** Where the Template flyout sits on screen, fixed in viewport px, and how tall it may grow. */
export interface FlyoutPosition {
  readonly left: number;
  readonly top: number;
  readonly maxHeight: number;
}
