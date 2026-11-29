import { describe, expect, it } from 'vitest';
import type { LogPage } from '../api/LogPage.ts';
import { EMPTY_LOG, logText, nextLog } from './logView.ts';

function page(bootId: string, seqs: number[], dropped = 0): LogPage {
  return {
    bootId,
    next: seqs.at(-1) ?? 0,
    dropped,
    entries: seqs.map((seq) => ({ seq, uptimeMs: seq * 1000, level: 'info', tag: 't', msg: `line ${seq}` })),
  };
}

describe('nextLog', () => {
  it('appends each page and reads on after its last line', () => {
    const first = nextLog(EMPTY_LOG, page('f4ke', [1, 2]));
    const second = nextLog(first, page('f4ke', [3]));

    expect(second.entries.map((entry) => entry.seq)).toEqual([1, 2, 3]);
    expect(second.after).toBe(3);
    expect(second.discarded).toBe(false);
  });

  it('remembers that lines were discarded', () => {
    const log = nextLog(nextLog(EMPTY_LOG, page('f4ke', [5, 6], 4)), page('f4ke', [7]));

    expect(log.discarded).toBe(true);
  });

  it('starts over on a new bootId, asking again from the start', () => {
    const before = nextLog(EMPTY_LOG, page('f4ke', [1, 2, 3]));

    const after = nextLog(before, page('b00t', []));

    expect(after).toEqual({ bootId: 'b00t', after: 0, entries: [], discarded: false });
  });

  it('keeps the newest lines when the view grows long', () => {
    const many = Array.from({ length: 2100 }, (_, index) => index + 1);

    const log = nextLog(EMPTY_LOG, page('f4ke', many));

    expect(log.entries).toHaveLength(2000);
    expect(log.entries[0]?.seq).toBe(101);
    expect(log.discarded).toBe(true);
  });
});

describe('logText', () => {
  it('writes one line per entry with time, level, tag and message', () => {
    const log = nextLog(EMPTY_LOG, page('f4ke', [1]));

    expect(logText(log.entries, (uptimeMs) => `t${uptimeMs}`)).toBe('t1000  INFO  t: line 1\n');
  });
});
