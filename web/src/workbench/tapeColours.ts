import type { TapeType } from '../media/TapeType.ts';

/** Screen colours of each Tape type, by `ESC C` code: the tape and the ink. Only the preview uses them. */
const COLOURS: Readonly<Record<number, { readonly tape: string; readonly ink: string }>> = {
  0: { tape: '#ffffff', ink: '#111111' },
  1: { tape: '#4d8fe0', ink: '#111111' },
  2: { tape: '#e04b45', ink: '#111111' },
  3: { tape: '#c9cdd2', ink: '#111111' },
  4: { tape: '#f6d63c', ink: '#111111' },
  5: { tape: '#d3ac4f', ink: '#111111' },
  6: { tape: '#4fb36a', ink: '#111111' },
  7: { tape: '#8cf06a', ink: '#111111' },
  8: { tape: '#ff6a7c', ink: '#111111' },
  9: { tape: '#d7dde2', ink: '#ffffff' },
  10: { tape: '#141414', ink: '#ffffff' },
  11: { tape: '#ffffff', ink: '#1b4fbf' },
  12: { tape: '#ffffff', ink: '#c42a22' },
};

const PAPER = { tape: '#ffffff', ink: '#111111' } as const;

/** The colours to draw a Media in: the Tape type's on tape, black on white on paper. */
export function labelColours(kind: 'tape' | 'paper', tapeType: TapeType): { readonly tape: string; readonly ink: string } {
  return kind === 'tape' ? (COLOURS[tapeType.escC] ?? PAPER) : PAPER;
}
