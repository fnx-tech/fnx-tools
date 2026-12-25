// The curl driver, against a stand-in program instead of curl: no host, no network.
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createFtps } from '../../scripts/lib/ftps.mjs';

const PASS = 'p4ss-w0rd-unique';
const USER = 'user-unique';
const settings = (mode = 'explicit') => ({ host: 'ftp.example.org', port: mode === 'explicit' ? 21 : 990, mode, user: USER, pass: PASS, dir: '/site' });

const temps = [];
afterEach(() => {
  for (const d of temps.splice(0)) rmSync(d, { recursive: true, force: true });
});

// The stand-in logs every call (arguments and the config read from standard input) and exits with the code in `exit.txt`.
function standIn({ exit = 0, exits = null, stderr = '', stdout = '' } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'fnx-curl-'));
  temps.push(dir);
  const log = join(dir, 'calls.jsonl');
  const program = join(dir, 'curl');
  writeFileSync(
    program,
    `#!/usr/bin/env node
const fs = require('node:fs');
const stdin = fs.readFileSync(0, 'utf8');
fs.appendFileSync(${JSON.stringify(log)}, JSON.stringify({ args: process.argv.slice(2), stdin }) + '\\n');
process.stderr.write(${JSON.stringify(stderr)});
process.stdout.write(${JSON.stringify(stdout)});
const exits = ${JSON.stringify(exits)};
const n = fs.readFileSync(${JSON.stringify(log)}, 'utf8').trim().split('\\n').length - 1;
process.exit(exits ? exits[Math.min(n, exits.length - 1)] : ${exit});
`,
  );
  chmodSync(program, 0o755);
  const calls = () =>
    existsSync(log)
      ? readFileSync(log, 'utf8')
          .trim()
          .split('\n')
          .filter(Boolean)
          .map((l) => JSON.parse(l))
      : [];
  return { program, calls };
}

const noWait = () => Promise.resolve();

describe('createFtps', () => {
  it('the password is never in the arguments and never in the error text', async () => {
    const s = standIn({ exit: 55, stderr: `curl: (55) failed for ${USER}:${PASS}@ftp.example.org` });
    const ftps = createFtps(settings(), { curl: s.program, sleep: noWait });
    const err = await ftps.deleteFile('a.js').catch((e) => e);
    expect(err.message).not.toContain(PASS);
    expect(err.message).not.toContain(USER);
    for (const call of s.calls()) {
      expect(call.args.join(' ')).not.toContain(PASS);
      expect(call.args.join(' ')).not.toContain(USER);
      expect(call.stdin).toContain(PASS);
    }
  });

  it('a failing send is retried 3 times with waits of 2, 4, 8 seconds, then reported with the file name', async () => {
    const s = standIn({ exit: 56, stderr: 'connection reset' });
    const waits = [];
    const ftps = createFtps(settings(), { curl: s.program, sleep: (ms) => Promise.resolve(waits.push(ms)) });
    await expect(ftps.sendFile('dir/app.js', '/tmp/whatever')).rejects.toThrow(/send dir\/app\.js/);
    // four send attempts, then one try to delete the .part
    expect(s.calls()).toHaveLength(5);
    expect(waits).toEqual([2000, 4000, 8000]);
  });

  it('a host that refuses the connection is retried with growing waits, then reported', async () => {
    const s = standIn({ exit: 7, stderr: 'connection refused' });
    const waits = [];
    const ftps = createFtps(settings(), { curl: s.program, sleep: (ms) => Promise.resolve(waits.push(ms)) });
    await expect(ftps.readFile('a.js')).rejects.toThrow(/exit 7/);
    expect(s.calls()).toHaveLength(4);
    expect(waits).toEqual([2000, 4000, 8000]);
  });

  it('a missing remote list reads as absent, a refused login is an error', async () => {
    const missing = standIn({ exit: 78 });
    expect(await createFtps(settings(), { curl: missing.program, sleep: noWait }).readFile('.fnx-upload.json')).toBeNull();
    const refused = standIn({ exit: 67 });
    const ftps = createFtps(settings(), { curl: refused.program, sleep: noWait });
    await expect(ftps.readFile('.fnx-upload.json')).rejects.toThrow(/refused the login/);
    expect(refused.calls()).toHaveLength(1);
  });

  it('reads a missing subfolder as no file, only when the folder above opens', async () => {
    const inside = { ...settings(), parentDir: 'site' };
    const fresh = standIn({ exits: [9, 0] });
    expect(await createFtps(inside, { curl: fresh.program, sleep: noWait }).readFile('.fnx-upload.json')).toBeNull();
    const wrong = standIn({ exit: 9 });
    await expect(createFtps(inside, { curl: wrong.program, sleep: noWait }).readFile('x')).rejects.toThrow(/folder above/);
    await expect(createFtps(settings(), { curl: wrong.program, sleep: noWait }).readFile('x')).rejects.toThrow(/exit 9/);
  });

  it('returns the bytes of a file that exists', async () => {
    const s = standIn({ stdout: 'hello' });
    expect((await createFtps(settings(), { curl: s.program }).readFile('x.txt')).toString()).toBe('hello');
  });

  it('explicit mode asks for TLS and implicit uses ftps://', async () => {
    const e = standIn();
    await createFtps(settings('explicit'), { curl: e.program }).readFile('a');
    expect(e.calls()[0].stdin).toContain('ssl-reqd');
    expect(e.calls()[0].stdin).toContain('url = "ftp://ftp.example.org:21/site/a"');
    const i = standIn();
    await createFtps(settings('implicit'), { curl: i.program }).readFile('a');
    expect(i.calls()[0].stdin).toContain('url = "ftps://ftp.example.org:990/site/a"');
    expect(i.calls()[0].stdin).not.toContain('insecure');
  });

  it('a send goes to <name>.part and is renamed', async () => {
    const s = standIn();
    await createFtps(settings(), { curl: s.program }).sendFile('d/app.js', '/tmp/f');
    const cfg = s.calls()[0].stdin;
    expect(cfg).toContain('/site/d/app.js.part"');
    expect(cfg).toContain('-RNFR app.js.part');
    expect(cfg).toContain('-RNTO app.js');
    expect(cfg).toContain('ftp-create-dirs');
  });

  it('deleting a file the host says is already gone is not an error', async () => {
    const s = standIn({ exits: [21, 78] });
    await expect(createFtps(settings(), { curl: s.program, sleep: noWait }).deleteFile('gone.js')).resolves.toBeDefined();
    expect(s.calls()).toHaveLength(2);
  });

  it('a delete the host refuses while the file is still there stops with the file name', async () => {
    const s = standIn({ exits: [21, 0] });
    await expect(createFtps(settings(), { curl: s.program, sleep: noWait }).deleteFile('stuck.js')).rejects.toThrow(/stuck\.js/);
  });

  it('a folder that cannot be removed fails once, without retries', async () => {
    const s = standIn({ exit: 21 });
    await expect(createFtps(settings(), { curl: s.program, sleep: noWait }).removeDir('api')).rejects.toThrow();
    expect(s.calls()).toHaveLength(1);
  });
});

describe('a failed send and the file mode', () => {
  it('a send whose rename fails deletes the .part and reports the original failure', async () => {
    const s = standIn({ exits: [21, 21, 21, 21, 0] });
    const ftps = createFtps(settings(), { curl: s.program, sleep: noWait });
    const error = await ftps.sendFile('config.php', '/tmp/f').catch((e) => e);
    expect(error.message).toMatch(/send config\.php/);
    expect(error.message).not.toContain('delete it by hand');
    const last = s.calls().at(-1).stdin;
    expect(last).toContain('DELE config.php.part');
  });

  it('says so when the .part cannot be deleted either', async () => {
    const s = standIn({ exit: 56 });
    const ftps = createFtps(settings(), { curl: s.program, sleep: noWait });
    const error = await ftps.sendFile('config.php', '/tmp/f').catch((e) => e);
    expect(error.message).toContain('config.php.part may be on the host');
    expect(error.message).not.toContain(PASS);
  });

  it('sets a mode with SITE CHMOD and reports whether the host did it', async () => {
    const accepted = standIn();
    expect(await createFtps(settings(), { curl: accepted.program }).setMode('d/config.php', '600')).toBe(true);
    expect(accepted.calls()[0].stdin).toContain('SITE CHMOD 600 config.php');
    const refused = standIn({ exit: 21 });
    expect(await createFtps(settings(), { curl: refused.program }).setMode('config.php', '600')).toBe(false);
    await expect(createFtps(settings(), { curl: accepted.program }).setMode('config.php', '600; x')).rejects.toThrow(/octal/);
  });
});
