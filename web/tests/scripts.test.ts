import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const repoRoot = fileURLToPath(new URL('../..', import.meta.url));
const versionsSh = readFileSync(join(repoRoot, 'scripts/lib/versions.sh'), 'utf8');
const idfVersion = /IDF_VERSION="(v[\d.]+)"/.exec(versionsSh)?.[1] ?? 'IDF_VERSION missing from versions.sh';
const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function run(command: string, args: string[], options: { cwd?: string; env?: NodeJS.ProcessEnv } = {}) {
  const result = spawnSync(command, args, { encoding: 'utf8', cwd: options.cwd ?? repoRoot, env: options.env ?? process.env });
  return { status: result.status, stdout: result.stdout.trim(), stderr: result.stderr.trim() };
}

function git(cwd: string, ...args: string[]) {
  return run('git', ['-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', ...args], { cwd }).stdout;
}

/** A throwaway clone-like repo holding a copy of `scripts/`. */
function scratchRepo(commits: number): string {
  const dir = mkdtempSync(join(tmpdir(), 'dymo-version-'));
  cpSync(join(repoRoot, 'scripts'), join(dir, 'scripts'), { recursive: true });
  git(dir, 'init', '-q');
  for (let i = 0; i < commits; i++) {
    writeFileSync(join(dir, 'file.txt'), `commit ${i}`);
    git(dir, 'add', '-A');
    git(dir, 'commit', '-q', '-m', `commit ${i}`);
  }
  return dir;
}

describe('scripts/version', () => {
  it('prints the commit count and the short hash', () => {
    const repo = scratchRepo(3);

    const { status, stdout } = run(join(repo, 'scripts/version'), []);

    expect(status).toBe(0);
    expect(stdout).toBe(`3-g${git(repo, 'rev-parse', '--short=7', 'HEAD')}`);
  });

  it('adds -dirty when a tracked file has changed', () => {
    const repo = scratchRepo(2);
    writeFileSync(join(repo, 'file.txt'), 'edited');

    expect(run(join(repo, 'scripts/version'), []).stdout).toMatch(/^2-g[0-9a-f]{7}-dirty$/);
  });

  it('ignores untracked files', () => {
    const repo = scratchRepo(1);
    writeFileSync(join(repo, 'untracked.txt'), 'new');

    expect(run(join(repo, 'scripts/version'), []).stdout).toMatch(/^1-g[0-9a-f]{7}$/);
  });

  it('works from any working directory', () => {
    const repo = scratchRepo(1);

    expect(run(join(repo, 'scripts/version'), [], { cwd: tmpdir() }).stdout).toMatch(/^1-g[0-9a-f]{7}$/);
  });
});

describe('serial port picking', () => {
  function pickPort(devices: string[], explicit = '') {
    const dev = mkdtempSync(join(tmpdir(), 'dymo-dev-'));
    for (const name of devices) {
      writeFileSync(join(dev, name), '');
    }
    const script = `source "${repoRoot}scripts/lib/common.sh"; pick_port "${explicit}"`;
    return { dev, ...run('bash', ['-c', script], { env: { ...process.env, DYMO_DEV_DIR: dev } }) };
  }

  it('uses --port when given, whatever is plugged in', () => {
    expect(pickPort(['cu.usbserial-1', 'cu.usbserial-2'], '/dev/ttyACM9').stdout).toBe('/dev/ttyACM9');
  });

  it.each(['cu.usbserial-110', 'cu.wchusbserial5', 'ttyUSB0'])('picks the only UART bridge, %s', (name) => {
    const { dev, stdout, status } = pickPort([name, 'cu.Bluetooth-Incoming-Port', 'ttyS0']);

    expect(status).toBe(0);
    expect(stdout).toBe(join(dev, name));
  });

  it('fails and lists the candidates when there are several', () => {
    const { dev, status, stderr } = pickPort(['cu.usbserial-1', 'ttyUSB0']);

    expect(status).not.toBe(0);
    expect(stderr).toContain(join(dev, 'cu.usbserial-1'));
    expect(stderr).toContain(join(dev, 'ttyUSB0'));
    expect(stderr).toContain('--port');
  });

  it('fails with a hint when none is plugged in', () => {
    const { status, stderr } = pickPort(['cu.Bluetooth-Incoming-Port']);

    expect(status).not.toBe(0);
    expect(stderr.split('\n')).toHaveLength(1);
    expect(stderr).toMatch(/UART/);
  });
});

describe('prerequisites', () => {
  const bareEnv = { PATH: '/usr/bin:/bin', HOME: tmpdir() };

  it('build-firmware fails in one line when ESP-IDF is missing', () => {
    const { status, stderr } = run(join(repoRoot, 'scripts/build-firmware'), [], { env: bareEnv });

    expect(status).not.toBe(0);
    expect(stderr.split('\n')).toHaveLength(1);
    expect(stderr).toContain(`ESP-IDF ${idfVersion}`);
  });

  it('build-firmware rejects another ESP-IDF version', () => {
    const fakeBin = mkdtempSync(join(tmpdir(), 'dymo-bin-'));
    writeFileSync(join(fakeBin, 'idf.py'), '#!/bin/sh\necho "ESP-IDF v5.5"\n', { mode: 0o755 });
    const env = { ...bareEnv, PATH: `${fakeBin}:/usr/bin:/bin`, IDF_PATH: fakeBin };

    const { status, stderr } = run(join(repoRoot, 'scripts/build-firmware'), [], { env });

    expect(status).not.toBe(0);
    expect(stderr).toMatch(new RegExp(`v5\\.5.*${escapeRegExp(idfVersion)}`));
  });

  it('build-web fails in one line when Node is missing', () => {
    const { status, stderr } = run(join(repoRoot, 'scripts/build-web'), [], { env: { HOME: tmpdir(), PATH: '/bin' } });

    expect(status).not.toBe(0);
    expect(stderr.split('\n')).toHaveLength(1);
    expect(stderr).toMatch(/Node/);
  });

  it('test rejects an unknown suite with the list of suites', () => {
    const { status, stderr } = run(join(repoRoot, 'scripts/test'), ['everything']);

    expect(status).not.toBe(0);
    expect(stderr).toMatch(/web\|browser\|e2e\|firmware\|all/);
  });

  it('dev rejects unknown arguments and a --device without a host', () => {
    for (const args of [['--fake'], ['--device'], ['--device', '']]) {
      const { status, stderr } = run(join(repoRoot, 'scripts/dev'), args);

      expect(status).not.toBe(0);
      expect(stderr).toContain('usage: scripts/dev [--device H]');
    }
  });

  it('dev fails in one line when Node is missing', () => {
    const { status, stderr } = run(join(repoRoot, 'scripts/dev'), [], { env: { HOME: tmpdir(), PATH: '/bin' } });

    expect(status).not.toBe(0);
    expect(stderr.split('\n')).toHaveLength(1);
    expect(stderr).toMatch(/Node/);
  });

  it('subset-fonts rejects arguments', () => {
    const { status, stderr } = run(join(repoRoot, 'scripts/subset-fonts'), ['--all']);

    expect(status).not.toBe(0);
    expect(stderr).toContain('usage: scripts/subset-fonts');
  });

  it('subset-fonts fails in one line when uv is missing', () => {
    const { status, stderr } = run(join(repoRoot, 'scripts/subset-fonts'), [], { env: bareEnv });

    expect(status).not.toBe(0);
    expect(stderr.split('\n')).toHaveLength(1);
    expect(stderr).toMatch(/uvx not found/);
  });

  it('subset-fonts leaves the committed fonts and licences alone when a later download fails', () => {
    const fakeBin = mkdtempSync(join(tmpdir(), 'dymo-bin-'));
    writeFileSync(join(fakeBin, 'uvx'), '#!/bin/sh\nexit 0\n', { mode: 0o755 });
    // Arimo downloads (as junk), then Archivo Narrow fails.
    const fakeCurl = [
      '#!/bin/bash',
      'while [[ $# -gt 1 ]]; do if [[ "$1" == "-o" ]]; then out="$2"; fi; shift; done',
      'if [[ "$1" == *archivonarrow* ]]; then echo "curl: (6) offline" >&2; exit 6; fi',
      'echo junk > "${out}"',
      '',
    ].join('\n');
    writeFileSync(join(fakeBin, 'curl'), fakeCurl, { mode: 0o755 });
    const licence = join(repoRoot, 'web/public/licences/arimo/OFL.txt');
    const before = readFileSync(licence, 'utf8');

    const { status } = run(join(repoRoot, 'scripts/subset-fonts'), [], { env: { ...bareEnv, PATH: `${fakeBin}:/usr/bin:/bin` } });

    expect(status).not.toBe(0);
    expect(readFileSync(licence, 'utf8')).toBe(before);
  });
});

describe('pinned versions', () => {
  it('runs browser tests in the Playwright container that matches the npm package', () => {
    const pkg = JSON.parse(readFileSync(join(repoRoot, 'web/package.json'), 'utf8')) as {
      devDependencies: Record<string, string>;
    };

    expect(versionsSh).toContain(`mcr.microsoft.com/playwright:v${pkg.devDependencies['@playwright/test']}-noble`);
    expect(pkg.devDependencies['playwright']).toBe(pkg.devDependencies['@playwright/test']);
  });

  it('uses the same ESP-IDF version in the scripts, the CI container and the README', () => {
    const ci = readFileSync(join(repoRoot, '.github/workflows/ci.yml'), 'utf8');
    const readme = readFileSync(join(repoRoot, 'README.md'), 'utf8');
    const ciTags = [...ci.matchAll(/espressif\/idf:(\S+)/g)].map((m) => m[1]);

    expect(idfVersion).toMatch(/^v\d+\.\d+\.\d+$/);
    expect(ciTags.length).toBeGreaterThan(0);
    expect(new Set(ciTags)).toEqual(new Set([idfVersion]));
    expect(readme).toContain(`<!-- renovate: espressif/idf -->ESP-IDF ${idfVersion} `);
  });
});
