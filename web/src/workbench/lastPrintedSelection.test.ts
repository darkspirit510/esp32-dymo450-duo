import { describe, expect, it } from 'vitest';
import { lastPrintedSelection } from './lastPrintedSelection.ts';

function ids(selection: ReturnType<typeof lastPrintedSelection>): [string, string] {
  return [selection.media.id, selection.tapeType.id];
}

describe('lastPrintedSelection', () => {
  it('opens on the Media of the printer that printed most recently', () => {
    const lastMedia = { label: 'paper-36x89', tape: { media: 'tape-19', tapeType: 10 } } as const;

    expect(ids(lastPrintedSelection({ ...lastMedia, latest: 'tape' }))).toEqual(['tape-19', 'white-on-black']);
    expect(ids(lastPrintedSelection({ ...lastMedia, latest: 'label' }))).toEqual(['paper-36x89', 'white-on-black']);
  });

  it('opens on the first catalogue entry with nothing stored', () => {
    expect(ids(lastPrintedSelection({}))).toEqual(['tape-6', 'black-on-white']);
  });

  it('opens on the one printer that has a value', () => {
    expect(ids(lastPrintedSelection({ label: 'paper-25x54' }))).toEqual(['paper-25x54', 'black-on-white']);
    expect(ids(lastPrintedSelection({ tape: { media: 'tape-24', tapeType: 4 } }))).toEqual(['tape-24', 'black-on-yellow']);
  });

  it('falls back to the first entry of the same printer for a slug no longer in the catalogue', () => {
    expect(ids(lastPrintedSelection({ label: 'paper-1x1', latest: 'label' }))).toEqual(['paper-28x89', 'black-on-white']);
    expect(ids(lastPrintedSelection({ tape: { media: 'tape-48', tapeType: 2 }, latest: 'tape' }))).toEqual(['tape-6', 'black-on-red']);
  });

  it('falls back to black on white for a Tape type that no longer exists', () => {
    expect(ids(lastPrintedSelection({ tape: { media: 'tape-12', tapeType: 99 }, latest: 'tape' }))).toEqual(['tape-12', 'black-on-white']);
  });
});
