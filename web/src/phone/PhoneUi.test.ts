import { describe, expect, it } from 'vitest';
import { PhoneUi } from './PhoneUi.ts';

describe('PhoneUi', () => {
  it('starts with no sheet open in portrait, and Format in the landscape side panel', () => {
    const ui = new PhoneUi();

    expect(ui.shownSheet({ landscape: false, tape: true })).toBeNull();
    expect(ui.shownSheet({ landscape: true, tape: true })).toBe('format');
  });

  it('opens one sheet at a time, and a second tap on its tab closes it', () => {
    const ui = new PhoneUi();

    ui.toggle('format');
    expect(ui.shownSheet({ landscape: false, tape: true })).toBe('format');
    ui.toggle('tape');
    expect(ui.shownSheet({ landscape: false, tape: true })).toBe('tape');
    ui.toggle('media');
    expect(ui.shownSheet({ landscape: false, tape: true })).toBe('media');
    ui.toggle('media');
    expect(ui.shownSheet({ landscape: false, tape: true })).toBeNull();
  });

  it('falls back to Format in landscape when the sheet closes', () => {
    const ui = new PhoneUi();
    ui.toggle('media');
    expect(ui.shownSheet({ landscape: true, tape: true })).toBe('media');

    ui.close();

    expect(ui.shownSheet({ landscape: true, tape: true })).toBe('format');
  });

  it('never shows the Tape sheet for paper', () => {
    const ui = new PhoneUi();
    ui.toggle('tape');

    expect(ui.shownSheet({ landscape: false, tape: false })).toBeNull();
    expect(ui.shownSheet({ landscape: true, tape: false })).toBe('format');
  });

  it('hides every sheet while typing, and closes the open one', () => {
    const ui = new PhoneUi();
    ui.toggle('tape');

    ui.startTyping();

    expect(ui.typing.value).toBe(true);
    expect(ui.shownSheet({ landscape: false, tape: true })).toBeNull();
    expect(ui.shownSheet({ landscape: true, tape: true })).toBeNull();
    ui.endTyping();
    expect(ui.typing.value).toBe(false);
    expect(ui.shownSheet({ landscape: false, tape: true })).toBeNull();
    expect(ui.shownSheet({ landscape: true, tape: true })).toBe('format');
  });

  it('ends typing when a sheet is opened', () => {
    const ui = new PhoneUi();
    ui.startTyping();

    ui.toggle('media');

    expect(ui.typing.value).toBe(false);
    expect(ui.shownSheet({ landscape: false, tape: true })).toBe('media');
  });
});
