import type { DeviceInfo } from '../src/api/DeviceInfo.ts';
import type { Job, PrinterKind } from '../src/api/Job.ts';
import type { Status } from '../src/api/Status.ts';
import { FAKE_SCENARIOS, type FakeScenario } from './FakeScenario.ts';

/** Largest legal body: a 325.12 cm tape, 23,040 rows × 16 bytes. */
const MAX_BODY_BYTES = 368_640;
const HEAD_DOTS: Record<PrinterKind, number> = { label: 672, tape: 128 };
/** ±3.0 mm in dots: 180 dpi tape, 300 dpi paper. */
const MAX_OFFSET_DOTS = { tape: 21, paper: 35 } as const;
const BOOT_ID = 'f4ke';
const HISTORY_LENGTH = 20;
const MAX_UINT32 = 4_294_967_295;
const COMMON_PRINT_PARAMS = ['printer', 'bytesPerRow', 'rows', 'copies', 'media'];

type MutableJob = { -readonly [K in keyof Job]: Job[K] } & {
  tapeType: number;
  body: Uint8Array;
  /** When the first copy started; `null` while waiting for media. */
  startedAt: number | null;
  /** Set by cancel: the job stops once this many copies are sent. */
  stopAfter: number | null;
  /** When the job reached its final state. */
  endedAt: number | null;
};

type Options = {
  /** The clock every timing reads; tests step it by hand. */
  readonly now?: () => number;
  /** How long one copy takes to send. */
  readonly copyMs?: number;
  /** The label settle window before a job counts as done. */
  readonly settleMs?: number;
  readonly version?: string;
};

/**
 * A stand-in ESP32 implementing the spec's HTTP API (section 12) on fetch `Request`/`Response`,
 * with scriptable printer states. Jobs advance from the clock whenever a request comes in, so tests
 * stay deterministic. It backs the Vite dev server, the e2e tests and the component tests.
 *
 * `/__fake/scenario` (POST `{ scenario }`) and `/__fake/jobs` (GET) script and inspect it over HTTP.
 */
export class FakeEsp32 {
  private readonly now: () => number;
  private readonly copyMs: number;
  private readonly settleMs: number;
  private readonly version: string;
  private readonly bootAt: number;

  private scenario: FakeScenario = 'ready';
  private job: MutableJob | null = null;
  private jobCounter = 0;
  private readonly received: { query: Record<string, string>; bytes: number }[] = [];
  private readonly history: (Job & { uptimeMs: number })[] = [];
  private readonly logs: { seq: number; uptimeMs: number; level: string; tag: string; msg: string }[] = [];
  private readonly calibration = new Map<string, { across: number; along: number }>();
  private labelPaperOut = false;
  private timeOffset: number | null = null;
  private hostname = 'dymo';
  private ntpServer = '';
  private verbose = false;
  private lastMedia: { -readonly [K in keyof DeviceInfo['lastMedia']]: DeviceInfo['lastMedia'][K] } = {};

  constructor(options: Options = {}) {
    this.now = options.now ?? Date.now;
    this.copyMs = options.copyMs ?? 400;
    this.settleMs = options.settleMs ?? 3000;
    this.version = options.version ?? '0-gfake000';
    this.bootAt = this.now();
    this.log('info', 'main', 'fake ESP32 booted');
  }

  setScenario(scenario: FakeScenario): void {
    this.scenario = scenario;
    this.log('info', 'fake', `scenario ${scenario}`);
    this.advance();
  }

  /** Answers one request. Rejects with a `TypeError`, like `fetch` does, for the API while offline. */
  async handle(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/__fake/')) {
      return this.handleScript(request, url);
    }
    if (this.scenario === 'offline') {
      throw new TypeError('Failed to fetch');
    }
    this.advance();
    const route = `${request.method} ${url.pathname}`;
    const calibrationSlug = /^PUT \/api\/calibration\/([^/]+)$/.exec(route)?.[1];
    if (calibrationSlug !== undefined) {
      return this.putCalibration(calibrationSlug, request);
    }
    switch (route) {
      case 'POST /api/print':
        return this.print(url, request);
      case 'POST /api/print/cancel':
        return this.cancel();
      case 'GET /api/print/last.bin':
        return this.lastBin();
      case 'GET /api/status':
        return this.status(url.searchParams);
      case 'GET /api/device':
        return json(200, this.device());
      case 'PUT /api/device/hostname':
        return this.putHostname(request);
      case 'PUT /api/device/ntp-server':
        return this.putNtpServer(request);
      case 'POST /api/device/forget-wifi':
        return this.forgetWifi();
      case 'GET /api/calibration':
        return json(200, Object.fromEntries(this.calibration));
      case 'POST /api/ota/upload':
      case 'POST /api/ota/install':
        await request.arrayBuffer();
        return this.isBusy() ? error('busy') : json(202, {});
      case 'POST /api/ota/check':
        return json(200, this.update());
      case 'POST /api/ota/ack':
        return json(200, {});
      case 'GET /api/diagnostics':
        return json(200, this.diagnostics());
      case 'GET /api/logs':
        return this.logsAfter(Number(url.searchParams.get('after') ?? '0'));
      case 'PUT /api/diagnostics/verbose':
        return this.putVerbose(request);
      default:
        return json(404, { error: 'not-found' });
    }
  }

  private async handleScript(request: Request, url: URL): Promise<Response> {
    if (request.method === 'POST' && url.pathname === '/__fake/scenario') {
      const body = (await readJson(request)) as { scenario?: unknown } | null;
      const scenario = FAKE_SCENARIOS.find((name) => name === body?.scenario);
      if (scenario === undefined) {
        return json(400, { error: 'bad-request' });
      }
      this.setScenario(scenario);
      return new Response(null, { status: 204 });
    }
    if (request.method === 'GET' && url.pathname === '/__fake/jobs') {
      return json(200, this.received);
    }
    return json(404, { error: 'not-found' });
  }

  /** Checks in the firmware's order (spec §12): geometry, size, then the other parameters; then busy, disconnected. */
  private async print(url: URL, request: Request): Promise<Response> {
    const body = new Uint8Array(await request.arrayBuffer());
    const params = strictParams(url.search);
    if (params === null) {
      return error('bad-request');
    }
    // The geometry check needs these three; without them there is nothing to check against.
    const printer = params.get('printer');
    const bytesPerRow = digits(params.get('bytesPerRow'), 0, MAX_UINT32);
    const rows = digits(params.get('rows'), 0, MAX_UINT32);
    if ((printer !== 'tape' && printer !== 'label') || bytesPerRow === null || rows === null) {
      return error('bad-request');
    }
    if (bytesPerRow === 0 || rows === 0 || bytesPerRow * 8 > HEAD_DOTS[printer] || bytesPerRow * rows !== body.length) {
      return error('bad-geometry');
    }
    if (body.length > MAX_BODY_BYTES) {
      return error('too-large');
    }
    const own = printer === 'tape' ? 'tapeType' : 'pageLength';
    const copies = digits(params.get('copies'), 1, 99);
    const media = params.get('media') ?? '';
    const known = [...params.keys()].every((name) => name === own || COMMON_PRINT_PARAMS.includes(name));
    if (copies === null || !isSlugOf(media, printer) || !known) {
      return error('bad-request');
    }
    const tapeType = printer === 'tape' ? digits(params.get('tapeType'), 0, 255) : 0;
    const pageLength = printer === 'label' ? digits(params.get('pageLength'), 1, 65535) : 1;
    if (tapeType === null || pageLength === null) {
      return error('bad-request');
    }
    if (this.isBusy()) {
      return error('busy');
    }
    if (this.scenario === 'disconnected') {
      return error('printer-disconnected');
    }

    this.jobCounter += 1;
    this.received.push({ query: Object.fromEntries(params), bytes: body.length });
    this.job = {
      id: `${BOOT_ID}-${this.jobCounter}`,
      printer,
      media,
      state: 'waiting-for-media',
      copies,
      copiesSent: 0,
      error: null,
      tapeType: tapeType ?? 0,
      body,
      startedAt: null,
      stopAfter: null,
      endedAt: null,
    };
    this.log('info', 'job', `job ${this.job.id}: ${copies} × ${media}`);
    this.advance();
    return json(202, { id: this.job.id });
  }

  private cancel(): Response {
    const job = this.job;
    if (job === null || (job.state !== 'sending' && job.state !== 'waiting-for-media')) {
      return json(200, {});
    }
    if (job.startedAt === null) {
      this.finish(job, 'cancelled', null);
    } else {
      // The copy in flight always finishes.
      job.stopAfter = Math.min(job.copies, Math.floor((this.now() - job.startedAt) / this.copyMs) + 1);
      this.advance();
    }
    return json(202, {});
  }

  private lastBin(): Response {
    if (this.isBusy()) {
      return error('busy');
    }
    if (this.job === null) {
      return error('no-job');
    }
    return new Response(this.job.body.slice(), {
      status: 200,
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Disposition': `attachment; filename="job-${this.job.id}-${this.job.media}.bin"`,
      },
    });
  }

  private status(params: URLSearchParams): Response {
    // Only `printer` and `now` are read; anything else in the query is ignored.
    const asked = params.get('printer');
    if (asked !== 'tape' && asked !== 'label') {
      return error('bad-request');
    }
    const rawNow = params.get('now');
    const now = rawNow === null ? null : digits(rawNow, 0, Number.MAX_SAFE_INTEGER);
    if (rawNow !== null && now === null) {
      return error('bad-request');
    }
    if (now !== null && now > 0) {
      this.timeOffset = now - this.uptime();
    }
    // While a job waits or runs, the poller stays on the job's printer.
    const checked: PrinterKind = this.job !== null && this.jobActive() ? this.job.printer : asked;
    const connected = this.scenario !== 'disconnected';
    const status: Status = {
      connected,
      checked,
      label: { state: checked !== 'label' || !connected ? 'not-checked' : this.labelPaperOut ? 'paper-out' : 'ready' },
      tape: { state: checked !== 'tape' || !connected ? 'not-checked' : this.scenario === 'no-cassette' ? 'no-cassette' : 'ready' },
      busy: this.isBusy(),
      job: this.job === null ? null : publicJob(this.job),
      version: this.version,
      uptimeMs: this.uptime(),
      time: this.timeOffset === null ? null : this.uptime() + this.timeOffset,
      timeSource: this.timeOffset === null ? 'none' : 'browser',
      update: this.update(),
      ota: { state: 'idle', done: 0, total: 0 },
      lastUpdate: null,
    };
    return json(200, status);
  }

  private device(): DeviceInfo {
    return {
      version: this.version,
      hostname: this.hostname,
      ip: '192.0.2.10',
      ssid: 'ExampleWifi',
      rssi: -58,
      mac: '00:00:5e:00:53:01',
      ntp: { configured: this.ntpServer, inUse: this.ntpServer === '' ? 'pool.ntp.org' : this.ntpServer, lastSyncAgoS: null },
      lastMedia: { ...this.lastMedia },
    };
  }

  private async putHostname(request: Request): Promise<Response> {
    const body = (await readJson(request)) as { hostname?: unknown } | null;
    if (this.isBusy()) {
      return error('busy');
    }
    const hostname = body?.hostname;
    if (typeof hostname !== 'string') {
      return error('bad-request');
    }
    if (!/^(?!-)[a-z0-9-]{1,63}(?<!-)$/.test(hostname)) {
      return error('invalid-hostname');
    }
    this.hostname = hostname;
    return json(200, {});
  }

  /** The device leaves the network for Setup mode; the fake answers again once scripted back to a scenario. */
  private forgetWifi(): Response {
    if (this.isBusy()) {
      return error('busy');
    }
    this.log('info', 'api', 'Forget Wi-Fi: back to Setup mode');
    this.scenario = 'offline';
    return json(202, {});
  }

  private async putNtpServer(request: Request): Promise<Response> {
    const body = (await readJson(request)) as { ntpServer?: unknown } | null;
    const server = body?.ntpServer;
    if (typeof server !== 'string' || (server !== '' && !/^[A-Za-z0-9](?:[A-Za-z0-9.-]{0,251}[A-Za-z0-9])?$/.test(server))) {
      return error('invalid-ntp-server');
    }
    this.ntpServer = server;
    return json(200, {});
  }

  private async putCalibration(slug: string, request: Request): Promise<Response> {
    const body = (await readJson(request)) as { across?: unknown; along?: unknown } | null;
    if (this.isBusy()) {
      return error('busy');
    }
    const kind = /^(tape|paper)-[a-z0-9-]+$/.exec(slug)?.[1] as 'tape' | 'paper' | undefined;
    if (kind === undefined) {
      return error('unknown-media');
    }
    const { across, along } = body ?? {};
    if (!Number.isInteger(across) || !Number.isInteger(along)) {
      return error('bad-request');
    }
    const limit = MAX_OFFSET_DOTS[kind];
    const [a, b] = [across as number, along as number];
    if (Math.abs(a) > limit || Math.abs(b) > limit || (kind === 'tape' && b !== 0)) {
      return error('out-of-range');
    }
    if (a === 0 && b === 0) {
      this.calibration.delete(slug);
    } else {
      this.calibration.set(slug, { across: a, along: b });
    }
    return json(200, {});
  }

  private async putVerbose(request: Request): Promise<Response> {
    const body = (await readJson(request)) as { verbose?: unknown } | null;
    if (typeof body?.verbose !== 'boolean') {
      return error('bad-request');
    }
    this.verbose = body.verbose;
    return json(200, {});
  }

  private diagnostics(): unknown {
    return { resetReason: 'power-on', uptimeMs: this.uptime(), bootId: BOOT_ID, verbose: this.verbose, jobs: this.history };
  }

  private logsAfter(after: number): Response {
    const entries = this.logs.filter((entry) => entry.seq > after);
    const next = this.logs.at(-1)?.seq ?? 0;
    return json(200, { bootId: BOOT_ID, next, dropped: false, entries });
  }

  private update(): Status['update'] {
    return { available: false, latest: null, checkedAgoS: null };
  }

  /** Moves the job on to where the clock says it is. */
  private advance(): void {
    if (this.scenario !== 'paper-out') {
      this.labelPaperOut = false;
    }
    const job = this.job;
    if (job === null || !this.jobActive()) {
      return;
    }
    const now = this.now();
    if (this.scenario === 'disconnected') {
      // Unplugged mid-job: the copies already sent count, the one in flight does not.
      if (job.startedAt !== null) {
        job.copiesSent = Math.min(job.stopAfter ?? job.copies, Math.floor((now - job.startedAt) / this.copyMs));
      }
      this.finish(job, 'failed', 'printer-disconnected');
      return;
    }
    if (job.startedAt === null) {
      if (job.printer === 'tape' && this.scenario === 'no-cassette') {
        return;
      }
      job.startedAt = now;
      job.state = 'sending';
    }
    const limit = job.stopAfter ?? job.copies;
    const sent = Math.min(limit, Math.floor((now - job.startedAt) / this.copyMs));
    const sentAt = job.startedAt + limit * this.copyMs;
    if (job.printer === 'label' && this.scenario === 'paper-out') {
      // The feed fails at once; the job is dropped and shows only after the settle window.
      if (now >= job.startedAt + this.copyMs + this.settleMs) {
        this.labelPaperOut = true;
        this.finish(job, 'failed', 'paper-out');
      }
      return;
    }
    job.copiesSent = sent;
    if (sent < limit) {
      return;
    }
    if (limit < job.copies) {
      this.finish(job, 'cancelled', null);
    } else if (job.printer === 'tape' || now >= sentAt + this.settleMs) {
      this.finish(job, 'done', null);
    }
  }

  private finish(job: MutableJob, state: 'done' | 'failed' | 'cancelled', code: string | null): void {
    job.state = state;
    job.error = code;
    job.endedAt = this.now();
    this.history.push({ ...publicJob(job), uptimeMs: this.uptime() });
    this.history.splice(0, Math.max(0, this.history.length - HISTORY_LENGTH));
    if (job.copiesSent > 0) {
      if (job.printer === 'tape') {
        this.lastMedia.tape = { media: job.media, tapeType: job.tapeType };
      } else {
        this.lastMedia.label = job.media;
      }
      this.lastMedia.latest = job.printer;
    }
    this.log(state === 'failed' ? 'warn' : 'info', 'job', `job ${job.id} ${state}${code === null ? '' : ` (${code})`}`);
  }

  private jobActive(): boolean {
    return this.job?.state === 'sending' || this.job?.state === 'waiting-for-media';
  }

  private isBusy(): boolean {
    return this.scenario === 'busy' || this.jobActive();
  }

  private uptime(): number {
    return this.now() - this.bootAt;
  }

  private log(level: string, tag: string, msg: string): void {
    this.logs.push({ seq: (this.logs.at(-1)?.seq ?? 0) + 1, uptimeMs: this.uptime(), level, tag, msg });
  }
}

function publicJob(job: MutableJob): Job {
  const { id, printer, media, state, copies, copiesSent, error: code } = job;
  return { id, printer, media, state, copies, copiesSent, error: code };
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

const ERROR_STATUS: Record<string, number> = {
  'busy': 409,
  'bad-request': 400,
  'bad-geometry': 400,
  'too-large': 413,
  'printer-disconnected': 503,
  'invalid-hostname': 400,
  'invalid-ntp-server': 400,
  'unknown-media': 400,
  'out-of-range': 400,
  'no-job': 404,
};

function error(code: string): Response {
  return json(ERROR_STATUS[code] ?? 400, { error: code });
}

async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

/**
 * The query read as strictly as the firmware's QueryParams: every pair has a name and `=`, no name twice,
 * no empty pair. Values are not percent-decoded, so an encoded value fails its own check.
 */
function strictParams(search: string): Map<string, string> | null {
  const params = new Map<string, string>();
  const query = search.startsWith('?') ? search.slice(1) : search;
  if (query === '') {
    return params;
  }
  for (const pair of query.split('&')) {
    const eq = pair.indexOf('=');
    if (eq <= 0 || params.has(pair.slice(0, eq))) {
      return null;
    }
    params.set(pair.slice(0, eq), pair.slice(eq + 1));
  }
  return params;
}

/** Plain decimal digits within `min`–`max` (no sign, spaces or hex), or `null`. */
function digits(value: string | null | undefined, min: number, max: number): number | null {
  if (value === null || value === undefined || !/^\d{1,19}$/.test(value)) {
    return null;
  }
  const number = Number(value);
  return number >= min && number <= max ? number : null;
}

/** A Media slug of `printer`: `tape-…` or `paper-…`, then `a–z 0–9 -`, at most 32 characters. */
function isSlugOf(media: string, printer: PrinterKind): boolean {
  const prefix = printer === 'tape' ? 'tape-' : 'paper-';
  return media.length > prefix.length && media.length <= 32 && media.startsWith(prefix) && /^[a-z0-9-]+$/.test(media);
}
