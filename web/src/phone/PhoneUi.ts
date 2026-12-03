import { signal } from '@preact/signals';

export type SheetKind = 'media' | 'format' | 'image' | 'tape';

/**
 * What the phone layout shows around the label: which sheet is open (one at a time) and whether the
 * user is typing. The Design, Media and printing stay in `WorkbenchState`, shared with the Workbench.
 */
export class PhoneUi {
  /** The sheet the user opened, or `null`. */
  readonly sheet = signal<SheetKind | null>(null);
  /** While typing, only the top bar and the label show. */
  readonly typing = signal(false);

  /** A tab or the media button: opens its sheet, closing any other, or closes it when it is open. */
  toggle(kind: SheetKind): void {
    this.typing.value = false;
    this.sheet.value = this.sheet.value === kind ? null : kind;
  }

  close(): void {
    this.sheet.value = null;
  }

  /** Focus went to the label: the sheet closes. */
  startTyping(): void {
    this.sheet.value = null;
    this.typing.value = true;
  }

  endTyping(): void {
    this.typing.value = false;
  }

  /**
   * The sheet to show: none while typing; the Tape sheet only for tape. In landscape the side panel
   * always shows one, Format when none is open.
   */
  shownSheet(screen: { landscape: boolean; tape: boolean }): SheetKind | null {
    if (this.typing.value) {
      return null;
    }
    const open = this.sheet.value === 'tape' && !screen.tape ? null : this.sheet.value;
    return open ?? (screen.landscape ? 'format' : null);
  }
}
