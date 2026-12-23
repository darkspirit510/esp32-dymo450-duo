import type { DeviceInfo } from '../src/api/DeviceInfo.ts';
import type { Job, PrinterKind } from '../src/api/Job.ts';
import type { Status } from '../src/api/Status.ts';
import { firmwareVersion, versionCount } from '../src/updates/firmwareFile.ts';
import { FAKE_SCENARIOS, type FakeScenario } from './FakeScenario.ts';

/** Largest legal body: a 325.12 cm tape, 23,040 rows × 16 bytes. */
const MAX_BODY_BYTES = 368_640;
const HEAD_DOTS: Record<PrinterKind, number> = { label: 672, tape: 128 };
/** ±3.0 mm in dots: 180 dpi tape, 300 dpi paper. */
const MAX_OFFSET_DOTS = { tape: 21, paper: 35 } as const;
const HISTORY_LENGTH = 20;
/** About 1,000 lines fit the firmware's 64 KB ring. */
const LOG_CAPACITY = 1000;
const MAX_UINT32 = 4_294_967_295;
const COMMON_PRINT_PARAMS = ['printer', 'bytesPerRow', 'rows', 'copies', 'media'];
/** What an install pretends to download. */
const RELEASE_IMAGE_BYTES = 1_400_000;

/** A running update: the GitHub download, or the restart into the new image. */
type RunningUpdate =
  | { readonly kind: 'installing'; readonly startedAt: number; readonly version: string }
  | { readonly kind: 'restarting'; readonly until: number; readonly version: string };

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
  /** This boot's code; a new fake is a new boot. */
  readonly bootId?: string;
  /** How many Device log lines are kept before the oldest go. */
  readonly logCapacity?: number;
  /** How long a restart into a new image takes; the device answers nothing meanwhile. */
  readonly restartMs?: number;
  /** How long an install's download takes. */
  readonly installMs?: number;
};

/**
 * A stand-in ESP32 implementing the spec's HTTP API (section 12) on fetch `Request`/`Response`,
 * with scriptable printer states. Jobs advance from the clock whenever a request comes in, so tests
 * stay deterministic. It backs the Vite dev server, the e2e tests and the component tests.
 *
 * `/__fake/scenario` (POST `{ scenario }`), `/__fake/release` (POST `{ latest, reachable?, rollsBack? }`) and
 * `/__fake/jobs` (GET) script and inspect it over HTTP.
 */
export class FakeEsp32 {
  private readonly now: () => number;
  private readonly copyMs: number;
  private readonly settleMs: number;
  private version: string;
  private bootAt: number;
  private readonly bootId: string;
  private readonly logCapacity: number;
  private readonly restartMs: number;
  private readonly installMs: number;

  private scenario: FakeScenario = 'ready';
  private job: MutableJob | null = null;
  private jobCounter = 0;
  private readonly received: { query: Record<string, string>; bytes: number }[] = [];
  private readonly history: (Job & { uptimeMs: number })[] = [];
  private readonly logs: { seq: number; uptimeMs: number; level: string; tag: string; msg: string }[] = [];
  private readonly calibration = new Map<string, { across: number; along: number }>();
  private labelPaperOut = false;
  private timeOffset: number | null = null;
  /** Uptime of the last NTP sync; once set, browser time is ignored for the rest of the boot. */
  private ntpSyncedAt: number | null = null;
  private lastSeq = 0;
  private hostname = 'dymo';
  private ntpServer = '';
  private verbose = false;
  private lastMedia: { -readonly [K in keyof DeviceInfo['lastMedia']]: DeviceInfo['lastMedia'][K] } = {};
  /** The latest published release's count, or `null` with none. */
  private release: string | null = null;
  private githubReachable = true;
  /** The next update rolls back instead of booting. */
  private rollsBack = false;
  /** Uptime of the last check that got an answer. */
  private checkedAt: number | null = null;
  private running: RunningUpdate | null = null;
  private otaError: string | null = null;
  private lastUpdate: Status['lastUpdate'] = null;

  constructor(options: Options = {}) {
    this.now = options.now ?? Date.now;
    this.copyMs = options.copyMs ?? 400;
    this.settleMs = options.settleMs ?? 2000;
    this.version = options.version ?? '0-gfake000';
    this.bootAt = this.now();
    this.bootId = options.bootId ?? 'f4ke';
    this.logCapacity = options.logCapacity ?? LOG_CAPACITY;
    this.restartMs = options.restartMs ?? 3000;
    this.installMs = options.installMs ?? 2000;
    this.log('info', 'main', 'fake ESP32 booted');
  }

  /** Scripts Last printed Media, as if a job had printed on that Media before. */
  setLastMedia(lastMedia: DeviceInfo['lastMedia']): void {
    this.lastMedia = { ...lastMedia };
  }

  setScenario(scenario: FakeScenario): void {
    this.scenario = scenario;
    this.log('info', 'fake', `scenario ${scenario}`);
    this.advance();
  }

  /** NTP synced at `epochMs`: the clock follows it, and browser time is ignored from now on. */
  syncNtp(epochMs: number): void {
    this.timeOffset = epochMs - this.uptime();
    this.ntpSyncedAt = this.uptime();
    this.log('info', 'sntp', `time synced from ${this.ntpInUse()}`);
  }

  /**
   * The latest release GitHub has (`'150'`), or none; as if the daily check just ran. `reachable: false` makes
   * Check now fail; `rollsBack` makes the next update roll back.
   */
  setRelease(latest: string | null, options: { reachable?: boolean; rollsBack?: boolean } = {}): void {
    this.release = latest;
    this.githubReachable = options.reachable ?? true;
    this.rollsBack = options.rollsBack ?? false;
    this.checkedAt = this.githubReachable ? this.uptime() : this.checkedAt;
  }

  /** Answers one request. Rejects with a `TypeError`, like `fetch` does, for the API while offline or restarting. */
  async handle(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/__fake/')) {
      return this.handleScript(request, url);
    }
    this.advanceUpdate();
    if (this.scenario === 'offline' || this.running?.kind === 'restarting') {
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
        return this.upload(request);
      case 'POST /api/ota/install':
        return this.install();
      case 'POST /api/ota/check':
        return this.check();
      case 'POST /api/ota/ack':
        this.lastUpdate = null;
        return json(200, {});
      case 'GET /api/diagnostics':
        return json(200, this.diagnostics());
      case 'GET /api/logs':
        return this.logsAfter(url.searchParams.get('after'));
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
    if (request.method === 'POST' && url.pathname === '/__fake/ntp-sync') {
      const body = (await readJson(request)) as { time?: unknown } | null;
      this.syncNtp(typeof body?.time === 'number' ? body.time : this.now());
      return new Response(null, { status: 204 });
    }
    if (request.method === 'POST' && url.pathname === '/__fake/release') {
      const body = (await readJson(request)) as { latest?: unknown; reachable?: unknown; rollsBack?: unknown } | null;
      const latest = typeof body?.latest === 'string' ? body.latest : null;
      this.setRelease(latest, { reachable: body?.reachable !== false, rollsBack: body?.rollsBack === true });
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
      id: `${this.bootId}-${this.jobCounter}`,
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
    if (now !== null && now > 0 && this.ntpSyncedAt === null) {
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
      timeSource: this.ntpSyncedAt !== null ? 'ntp' : this.timeOffset === null ? 'none' : 'browser',
      update: this.update(),
      ota: this.ota(),
      lastUpdate: this.lastUpdate,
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
      ntp: {
        configured: this.ntpServer,
        inUse: this.ntpInUse(),
        lastSyncAgoS: this.ntpSyncedAt === null ? null : Math.floor((this.uptime() - this.ntpSyncedAt) / 1000),
      },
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
    if (typeof server !== 'string') {
      return error('bad-request');
    }
    if (!isNtpServer(server)) {
      return error('invalid-ntp-server');
    }
    this.ntpServer = server;
    this.log('info', 'sntp', `SNTP restarted with ${this.ntpInUse()}`);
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
    this.log('info', 'diag', `verbose logging ${body.verbose ? 'on' : 'off'}`);
    return json(200, {});
  }

  private diagnostics(): unknown {
    return { resetReason: 'power-on', uptimeMs: this.uptime(), bootId: this.bootId, verbose: this.verbose, jobs: this.history };
  }

  /** As the firmware: lines after `after` (plain digits, 0 when missing), and how many it missed. */
  private logsAfter(rawAfter: string | null): Response {
    const after = rawAfter === null ? 0 : digits(rawAfter, 0, MAX_UINT32);
    if (after === null) {
      return error('bad-request');
    }
    const oldest = this.logs[0]?.seq ?? this.lastSeq + 1;
    const dropped = after + 1 < oldest && after < this.lastSeq ? oldest - after - 1 : 0;
    const entries = this.logs.filter((entry) => entry.seq > after);
    return json(200, { bootId: this.bootId, next: this.lastSeq, dropped, entries });
  }

  private ntpInUse(): string {
    return this.ntpServer === '' ? 'pool.ntp.org' : this.ntpServer;
  }

  private update(): Status['update'] {
    const latest = this.release === null ? null : versionCount(this.release);
    const running = versionCount(this.version);
    return {
      available: latest !== null && running !== null && latest > running,
      latest: this.release,
      checkedAgoS: this.checkedAt === null ? null : Math.floor((this.uptime() - this.checkedAt) / 1000),
    };
  }

  private check(): Response {
    if (!this.githubReachable) {
      return error('ota-no-internet');
    }
    this.checkedAt = this.uptime();
    return json(200, this.update());
  }

  /** As the firmware: busy first, then the app descriptor before anything is written; then the restart. */
  private async upload(request: Request): Promise<Response> {
    const body = new Uint8Array(await request.arrayBuffer());
    if (this.isBusy()) {
      return error('busy');
    }
    const version = firmwareVersion(body);
    if (version === null) {
      this.otaError = 'ota-wrong-image';
      return error('ota-wrong-image');
    }
    this.log('info', 'ota', `firmware upload of ${body.length} bytes`);
    this.otaError = null;
    this.running = { kind: 'restarting', until: this.now() + this.restartMs, version };
    return json(202, {});
  }

  private install(): Response {
    if (this.release === null) {
      return error('bad-request');
    }
    if (this.isBusy()) {
      return error('busy');
    }
    this.log('info', 'ota', `installing release v${this.release}`);
    this.otaError = null;
    this.running = { kind: 'installing', startedAt: this.now(), version: `${this.release}-gfake000` };
    return json(202, {});
  }

  private ota(): Status['ota'] {
    const running = this.running;
    if (running?.kind === 'installing') {
      const done = Math.min(RELEASE_IMAGE_BYTES, Math.floor((RELEASE_IMAGE_BYTES * (this.now() - running.startedAt)) / this.installMs));
      return { state: 'downloading', done, total: RELEASE_IMAGE_BYTES, error: null };
    }
    return { state: 'idle', done: 0, total: 0, error: this.otaError };
  }

  /** Moves a running update on: the download ends in the restart, the restart in a new boot. */
  private advanceUpdate(): void {
    const running = this.running;
    if (running?.kind === 'installing' && this.now() >= running.startedAt + this.installMs) {
      this.running = { kind: 'restarting', until: running.startedAt + this.installMs + this.restartMs, version: running.version };
    }
    if (this.running?.kind === 'restarting' && this.now() >= this.running.until) {
      this.reboot(this.running.version);
    }
  }

  /** A new boot: into `target`, or back into the running Version when it rolls back. Jobs and uptime start over. */
  private reboot(target: string): void {
    this.lastUpdate = { result: this.rollsBack ? 'rolled-back' : 'ok', version: target };
    if (!this.rollsBack) {
      this.version = target;
    }
    this.rollsBack = false;
    this.running = null;
    this.job = null;
    this.bootAt = this.now();
    this.timeOffset = null;
    this.ntpSyncedAt = null;
    // The check once after boot.
    this.checkedAt = this.githubReachable ? 0 : null;
    this.log('info', 'main', `fake ESP32 booted ${this.version}`);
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
    for (let copy = job.copiesSent + 1; copy <= sent; copy++) {
      this.log('debug', 'job', `job ${job.id}: copy ${copy} sent`);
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
    return this.scenario === 'busy' || this.jobActive() || this.running !== null;
  }

  private uptime(): number {
    return this.now() - this.bootAt;
  }

  /** Adds a Device log line; tests use it for lines the fake doesn't write itself. Debug lines are kept only while Verbose logging is on, as on the device. */
  log(level: string, tag: string, msg: string): void {
    if (level === 'debug' && !this.verbose) {
      return;
    }
    this.lastSeq += 1;
    this.logs.push({ seq: this.lastSeq, uptimeMs: this.uptime(), level, tag, msg });
    this.logs.splice(0, Math.max(0, this.logs.length - this.logCapacity));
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
  'ota-wrong-image': 400,
  'ota-verify-failed': 400,
  'ota-no-internet': 502,
  'ota-download-failed': 502,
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

/**
 * As the firmware's NtpServerSetting: empty (automatic), a dotted-quad IPv4 address, or a hostname of
 * dot-separated DNS labels (letters in either case, at most 253 characters).
 */
function isNtpServer(server: string): boolean {
  if (server === '') {
    return true;
  }
  if (server.length > 253) {
    return false;
  }
  const parts = server.split('.');
  if (/^[0-9.]+$/.test(server)) {
    return parts.length === 4 && parts.every((part) => /^(0|[1-9]\d{0,2})$/.test(part) && Number(part) <= 255);
  }
  return parts.every((label) => /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/.test(label));
}

/** A Media slug of `printer`: `tape-…` or `paper-…`, then `a–z 0–9 -`, at most 32 characters. */
function isSlugOf(media: string, printer: PrinterKind): boolean {
  const prefix = printer === 'tape' ? 'tape-' : 'paper-';
  return media.length > prefix.length && media.length <= 32 && media.startsWith(prefix) && /^[a-z0-9-]+$/.test(media);
}
