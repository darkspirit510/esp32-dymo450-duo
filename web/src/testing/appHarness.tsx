import { render } from 'vitest-browser-preact';
import { FakeEsp32 } from '../../fake-api/FakeEsp32.ts';
import { App } from '../App.tsx';
import type { Design } from '../design/Design.ts';
import type { Media } from '../media/Media.ts';
import { BrowserSettings } from '../persistence/BrowserSettings.ts';
import { fetchUploader } from './fetchUploader.ts';

/**
 * The App wired to a fresh fake ESP32 for the Browser Mode component tests. Call `reset()` in
 * `beforeEach`, after `loadBundledFonts()` in `beforeAll`.
 */
export const harness = {
  fake: new FakeEsp32(),
  settings: new BrowserSettings(() => window.localStorage),
  /** The fake's clock while it is manual, else `null` (the fake follows real time). */
  clock: null as number | null,
  /** How often the App asked to reload the page after an update. */
  reloads: 0,

  /**
   * A fresh fake and empty localStorage. With `manualClock`, the fake's time stands still until
   * `advance()`, so a test steps a job copy by copy; copies then take 1000 ms each. `version` is the
   * fake's running Version; an install's download and a restart take `installMs` and `restartMs`.
   */
  reset(options: { manualClock?: boolean; version?: string; restartMs?: number; installMs?: number } = {}): void {
    this.clock = options.manualClock === true ? 1_000_000 : null;
    this.reloads = 0;
    const update = {
      restartMs: options.restartMs ?? 400,
      installMs: options.installMs ?? 400,
      ...(options.version === undefined ? {} : { version: options.version }),
    };
    this.fake = new FakeEsp32(
      options.manualClock === true
        ? { now: () => this.clock ?? 0, copyMs: 1000, settleMs: 1000, ...update }
        : { copyMs: 20, settleMs: 20, ...update },
    );
    window.localStorage.clear();
    this.settings = new BrowserSettings(() => window.localStorage);
  },

  /**
   * Stores a Draft made for `media` as if that Media had been printed last, so the page opens on it without the
   * reload dialog.
   */
  saveDraft(design: Design, media: Media): void {
    this.settings.saveDraft(design, media);
    this.fake.setLastMedia(media.kind === 'tape' ? { tape: { media: media.id, tapeType: 0 }, latest: 'tape' } : { label: media.id, latest: 'label' });
  },

  /** Moves the manual clock on by `ms`. */
  advance(ms: number): void {
    if (this.clock === null) {
      throw new Error('advance() needs reset({ manualClock: true })');
    }
    this.clock += ms;
  },
};

/** `fetch` with the API answered by the fake; everything else (the licence files) goes to the dev server. */
export function fakeFetch(override?: (request: Request) => Response | Promise<Response> | undefined): typeof fetch {
  return async (input, init) => {
    const request = new Request(new URL(input instanceof Request ? input.url : String(input), window.location.origin), init);
    const path = new URL(request.url).pathname;
    if (!path.startsWith('/api/')) {
      return window.fetch(request);
    }
    return override?.(request) ?? harness.fake.handle(request);
  };
}

/** `printedMs` is how long ✓ Printed shows; `restartWaitMs` how long Restarting… shows while the device is gone. */
export function renderApp(
  options: { languages?: string[]; fetch?: typeof fetch; pollMs?: number; printedMs?: number; restartWaitMs?: number } = {},
) {
  const fetch = options.fetch ?? fakeFetch();
  return render(
    <App
      version="142-gabc1234"
      fetch={fetch}
      uploadFirmware={fetchUploader(fetch)}
      restartWaitMs={options.restartWaitMs}
      onNewFirmware={() => {
        harness.reloads += 1;
      }}
      settings={harness.settings}
      languages={options.languages ?? ['en-GB']}
      pollMs={options.pollMs ?? 30}
      printedMs={options.printedMs ?? 600}
    />,
  );
}

export function pause(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function receivedJobs(): Promise<{ query: Record<string, string>; bytes: number }[]> {
  return (await (await harness.fake.handle(new Request('http://fake/__fake/jobs'))).json()) as { query: Record<string, string>; bytes: number }[];
}
