import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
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

  it('uses the same ESP-IDF version in the scripts, the CI container and the development guide', () => {
    const ci = readFileSync(join(repoRoot, '.github/workflows/ci.yml'), 'utf8');
    const guide = readFileSync(join(repoRoot, 'docs/development.md'), 'utf8');
    const ciTags = [...ci.matchAll(/espressif\/idf:(\S+)/g)].map((m) => m[1]);

    expect(idfVersion).toMatch(/^v\d+\.\d+\.\d+$/);
    expect(ciTags.length).toBeGreaterThan(0);
    expect(new Set(ciTags)).toEqual(new Set([idfVersion]));
    expect(guide).toContain(`<!-- renovate: espressif/idf -->ESP-IDF ${idfVersion} `);
  });

  it('skips ci on pull requests that only change docs, but not for the development guide', () => {
    const ci = readFileSync(join(repoRoot, '.github/workflows/ci.yml'), 'utf8');
    const filter = [
      '    paths:',
      "      - '**'",
      "      - '!**.md'",
      "      - '!LICENSE'",
      "      - '!docs/images/**'",
      '      # read by the version tests in web/tests/scripts.test.ts',
      "      - 'docs/development.md'",
    ].join('\n');

    expect(ci).toContain(`  pull_request:\n${filter}\n`);
    expect(ci).toMatch(/\n  workflow_call:\n\n/);
  });

  it('leaves pushes to the release workflow, so main builds once per merge', () => {
    const ci = readFileSync(join(repoRoot, '.github/workflows/ci.yml'), 'utf8');

    expect(ci).not.toMatch(/^ {2}push:/m);
  });

  it('lets Renovate bump the ESP-IDF version in the development guide', () => {
    const renovate = JSON.parse(readFileSync(join(repoRoot, 'renovate.json'), 'utf8')) as {
      customManagers: { managerFilePatterns: string[]; matchStrings: string[] }[];
    };
    const marker = renovate.customManagers.find((manager) =>
      manager.matchStrings.some((match) => match.startsWith('<!-- renovate: espressif/idf -->')),
    );

    expect(marker?.managerFilePatterns).toEqual(['/^docs/development\\.md$/']);
  });
});

/** The start of an app image with `version` in its app descriptor, as `firmware/build/dymo450duo.bin` begins. */
function appImage(version: string): Uint8Array {
  const bytes = new Uint8Array(4096);
  bytes[0] = 0xe9;
  bytes.set([0x32, 0x54, 0xcd, 0xab], 32);
  bytes.set(new TextEncoder().encode(version), 48);
  bytes.set(new TextEncoder().encode('dymo450duo'), 80);
  return bytes;
}

/** A scratch repo whose firmware build holds an app image of `version`, plus the merged full-flash.bin. */
function builtRepo(commits: number, version: (repo: string) => string): string {
  const repo = scratchRepo(commits);
  mkdirSync(join(repo, 'firmware/build'), { recursive: true });
  writeFileSync(join(repo, 'firmware/build/dymo450duo.bin'), appImage(version(repo)));
  writeFileSync(join(repo, 'firmware/build/full-flash.bin'), 'merged image');
  return repo;
}

describe('scripts/deploy', () => {
  /**
   * A curl that plays the device: status replies `before` until the upload, then `after`; the upload answers
   * `upload` (body, then the HTTP status on the last line). Diagnostics name boot `b0`, and `b1` after the upload
   * unless the device `restarts: false`. Every call is logged.
   */
  function fakeDevice(replies: { before: string; after: string; upload?: string; restarts?: boolean }) {
    const bin = mkdtempSync(join(tmpdir(), 'dymo-curl-'));
    writeFileSync(join(bin, 'before.json'), replies.before);
    writeFileSync(join(bin, 'after.json'), replies.after);
    writeFileSync(join(bin, 'upload.txt'), replies.upload ?? '{}\n202');
    const nextBoot = replies.restarts === false ? 'b0' : 'b1';
    const curl = [
      '#!/bin/bash',
      `dir="${bin}"`,
      'echo "$*" >> "${dir}/calls.log"',
      'url="${@: -1}"',
      'case "${url}" in',
      '  */api/ota/upload) touch "${dir}/uploaded"; cat "${dir}/upload.txt" ;;',
      '  */api/status*) if [[ -f "${dir}/uploaded" ]]; then cat "${dir}/after.json"; else cat "${dir}/before.json"; fi ;;',
      `  */api/diagnostics) if [[ -f "\${dir}/uploaded" ]]; then echo '{"bootId":"${nextBoot}","jobs":[]}'; else echo '{"bootId":"b0","jobs":[]}'; fi ;;`,
      '  *) exit 7 ;;',
      'esac',
      '',
    ].join('\n');
    writeFileSync(join(bin, 'curl'), curl, { mode: 0o755 });
    const env = { ...process.env, PATH: `${bin}:/usr/bin:/bin`, DYMO_DEPLOY_WAIT_S: '1', DYMO_DEPLOY_POLL_S: '0.1' };
    const calls = () => (existsSync(join(bin, 'calls.log')) ? readFileSync(join(bin, 'calls.log'), 'utf8') : '');
    return { env, calls, uploaded: () => existsSync(join(bin, 'uploaded')) };
  }

  /** A status reply; `last` is the lastUpdate result, `null` before one or while the new boot's self-test runs. */
  const status = (version: string, uptimeMs: number, last: 'ok' | 'rolled-back' | null = null, target = version) =>
    `{"connected":true,"busy":false,"version":"${version}","uptimeMs":${uptimeMs},"lastUpdate":${
      last === null ? 'null' : `{"result":"${last}","version":"${target}"}`
    }}`;

  it('uploads the build to dymo.local and succeeds once the new boot reports the built Version', () => {
    const repo = builtRepo(3, () => '3-gabc1234');
    const device = fakeDevice({ before: status('2-g0000000', 600000), after: status('3-gabc1234', 4000, 'ok') });

    const { status: exit, stdout, stderr } = run(join(repo, 'scripts/deploy'), ['--no-build'], { env: device.env });

    expect(stderr).toBe('');
    expect(exit).toBe(0);
    expect(stdout).toContain('3-gabc1234');
    expect(device.calls()).toContain('--data-binary @');
    expect(device.calls()).toContain('http://dymo.local/api/ota/upload');
  });

  it('deploys to another host', () => {
    const repo = builtRepo(1, () => '1-gabc1234');
    const device = fakeDevice({ before: status('1-gabc1234', 600000), after: status('1-gabc1234', 3000, 'ok') });

    expect(run(join(repo, 'scripts/deploy'), ['--host', '192.0.2.10', '--no-build'], { env: device.env }).status).toBe(0);
    expect(device.calls()).toContain('http://192.0.2.10/api/ota/upload');
  });

  it('refuses while the device is busy, without uploading', () => {
    const repo = builtRepo(1, () => '1-gabc1234');
    const device = fakeDevice({ before: status('1-gabc1234', 600000).replace('"busy":false', '"busy":true'), after: '' });

    const { status: exit, stderr } = run(join(repo, 'scripts/deploy'), ['--no-build'], { env: device.env });

    expect(exit).not.toBe(0);
    expect(stderr).toMatch(/busy/);
    expect(device.uploaded()).toBe(false);
  });

  it('fails with the code when the device refuses the image', () => {
    const repo = builtRepo(1, () => '1-gabc1234');
    const device = fakeDevice({ before: status('0-g0000000', 600000), after: '', upload: '{"error":"ota-wrong-image"}\n400' });

    const { status: exit, stderr } = run(join(repo, 'scripts/deploy'), ['--no-build'], { env: device.env });

    expect(exit).not.toBe(0);
    expect(stderr).toContain('ota-wrong-image');
  });

  it('fails when the device comes back with another Version, as after a rollback', () => {
    const repo = builtRepo(3, () => '3-gabc1234');
    const device = fakeDevice({ before: status('2-g0000000', 600000), after: status('2-g0000000', 4000, 'rolled-back', '3-gabc1234') });

    const { status: exit, stderr } = run(join(repo, 'scripts/deploy'), ['--no-build'], { env: device.env });

    expect(exit).not.toBe(0);
    expect(stderr).toContain('2-g0000000');
    expect(stderr).toContain('3-gabc1234');
  });

  it('does not take the old boot for the new one when the Version is the same', () => {
    const repo = builtRepo(1, () => '1-gabc1234');
    // The device never restarts: same Version, uptime still running on.
    const device = fakeDevice({ before: status('1-gabc1234', 600000), after: status('1-gabc1234', 601000, 'ok'), restarts: false });

    expect(run(join(repo, 'scripts/deploy'), ['--no-build'], { env: device.env }).status).not.toBe(0);
  });

  it('tells the new boot by its boot ID, even right after a previous deploy', () => {
    const repo = builtRepo(4, () => '4-gabc1234');
    // The device had been up 8 s when this deploy began; the new boot confirms at 12 s of its own uptime.
    const device = fakeDevice({ before: status('3-g0000000', 8000), after: status('4-gabc1234', 12000, 'ok') });

    expect(run(join(repo, 'scripts/deploy'), ['--no-build'], { env: device.env }).status).toBe(0);
  });

  it('waits out the self-test: the new image does not count as running before it passed', () => {
    const repo = builtRepo(3, () => '3-gabc1234');
    // Booted the new image, but lastUpdate stays hidden until the self-test passes; here it never does.
    const device = fakeDevice({ before: status('2-g0000000', 600000), after: status('3-gabc1234', 4000) });

    const { status: exit, stderr } = run(join(repo, 'scripts/deploy'), ['--no-build'], { env: device.env });

    expect(exit).not.toBe(0);
    expect(stderr).toContain('3-gabc1234');
  });

  it('fails when the device is not reachable, and rejects unknown arguments', () => {
    const repo = builtRepo(1, () => '1-gabc1234');
    const device = fakeDevice({ before: '', after: '' });
    const unreachable = run(join(repo, 'scripts/deploy'), ['--host', 'nowhere.invalid', '--no-build'], { env: { ...device.env, PATH: '/usr/bin:/bin' } });

    expect(unreachable.status).not.toBe(0);
    expect(unreachable.stderr).toContain('nowhere.invalid');
    for (const args of [['--fast'], ['--host']]) {
      const { status: exit, stderr } = run(join(repo, 'scripts/deploy'), args);
      expect(exit).not.toBe(0);
      expect(stderr).toContain('usage: scripts/deploy [--host H] [--no-build]');
    }
  });
});

describe('release workflow', () => {
  const release = readFileSync(join(repoRoot, '.github/workflows/release.yml'), 'utf8');

  it('releases every push to main that changes more than docs', () => {
    const trigger = [
      'on:',
      '  push:',
      "    branches: ['main']",
      '    paths:',
      "      - '**'",
      "      - '!**.md'",
      "      - '!LICENSE'",
      "      - '!docs/images/**'",
      '',
    ].join('\n');

    expect(release).toContain(trigger);
    expect(release).not.toMatch(/^ {4}tags:/m);
  });

  it('runs the ci jobs before it releases', () => {
    expect(release).toContain('  ci:\n    uses: ./.github/workflows/ci.yml\n');
    expect(release).toContain('    needs: ci\n');
  });

  it('releases one merge at a time and never cancels a release under way', () => {
    expect(release).toContain('concurrency:\n  group: release\n  cancel-in-progress: false\n');
  });

  it('tags the pushed commit v<count> itself', () => {
    expect(release).toContain('tag="v$(scripts/version | cut -d- -f1)"');
    expect(release).toContain('--target "$GITHUB_SHA"');
    expect(release).not.toContain('--verify-tag');
  });

  it('names the merged image after the tag but keeps firmware.bin, the name devices pull for an update', () => {
    expect(release).toContain('"$DIR/firmware.bin" "$DIR/dymo450duo-${TAG}-full-flash.bin" "$DIR/SHA256SUMS"');
  });
});

describe('scripts/release-assets', () => {
  it('collects firmware.bin, dymo450duo-v<count>-full-flash.bin and their SHA256SUMS for a tag matching the Version', () => {
    const repo = builtRepo(3, (dir) => run(join(dir, 'scripts/version'), []).stdout);

    const { status: exit, stdout, stderr } = run(join(repo, 'scripts/release-assets'), ['v3']);

    expect(stderr).toBe('');
    expect(exit).toBe(0);
    const out = join(repo, 'firmware/build/release');
    expect(stdout).toBe(out);
    expect(readFileSync(join(out, 'firmware.bin'))).toEqual(Buffer.from(appImage(run(join(repo, 'scripts/version'), []).stdout)));
    expect(readFileSync(join(out, 'dymo450duo-v3-full-flash.bin'), 'utf8')).toBe('merged image');
    expect(existsSync(join(out, 'full-flash.bin'))).toBe(false);
    const sums = readFileSync(join(out, 'SHA256SUMS'), 'utf8');
    expect(sums).toMatch(/^[0-9a-f]{64} {2}firmware\.bin\n[0-9a-f]{64} {2}dymo450duo-v3-full-flash\.bin\n$/);
    expect(sums).toContain(`${createHash('sha256').update('merged image').digest('hex')}  dymo450duo-v3-full-flash.bin`);
  });

  it('fails when the tag is not the Version count', () => {
    const repo = builtRepo(3, (dir) => run(join(dir, 'scripts/version'), []).stdout);

    const { status: exit, stderr } = run(join(repo, 'scripts/release-assets'), ['v4']);

    expect(exit).not.toBe(0);
    expect(stderr).toContain('v4');
    expect(stderr).toMatch(/3-g[0-9a-f]{7}/);
  });

  it('fails for a -dirty build', () => {
    const repo = builtRepo(2, (dir) => run(join(dir, 'scripts/version'), []).stdout);
    writeFileSync(join(repo, 'file.txt'), 'edited');

    const { status: exit, stderr } = run(join(repo, 'scripts/release-assets'), ['v2']);

    expect(exit).not.toBe(0);
    expect(stderr).toContain('-dirty');
  });

  it('fails when the build is not of the checked-out commit', () => {
    const repo = builtRepo(2, () => '2-g0000000');

    const { status: exit, stderr } = run(join(repo, 'scripts/release-assets'), ['v2']);

    expect(exit).not.toBe(0);
    expect(stderr).toContain('2-g0000000');
  });

  it('wants a v<count> tag', () => {
    const repo = builtRepo(1, (dir) => run(join(dir, 'scripts/version'), []).stdout);

    for (const args of [[], ['1'], ['v1', 'v2']]) {
      const { status: exit, stderr } = run(join(repo, 'scripts/release-assets'), args);
      expect(exit).not.toBe(0);
      expect(stderr).toContain('usage: scripts/release-assets v<count>');
    }
  });
});
