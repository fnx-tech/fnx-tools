// The whole upload run, against an in-memory stand-in host.
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { keepCopy, listCopies } from '../../scripts/lib/build-copies.mjs';
import { GUARD } from '../../scripts/lib/list-guard.mjs';
import { LIST_FILE, parseList } from '../../scripts/lib/upload-plan.mjs';
import { TARGETS } from '../../scripts/lib/upload-targets.mjs';
import { checkLocked, upload } from '../../scripts/upload.mjs';

const temps = [];
const folder = (files) => {
  const dir = mkdtempSync(join(tmpdir(), 'fnx-up-'));
  temps.push(dir);
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(join(dir, ...rel.split('/').slice(0, -1)), { recursive: true });
    writeFileSync(join(dir, ...rel.split('/')), text);
  }
  return dir;
};
afterEach(() => {
  for (const d of temps.splice(0)) rmSync(d, { recursive: true, force: true });
});

function fakeHost(initial = {}) {
  const files = new Map(Object.entries(initial));
  const host = {
    files,
    sends: [],
    deletes: [],
    failAfter: Number.POSITIVE_INFINITY,
    delay: null,
    failOn: null,
    started: [],
    ops: {
      readFile: async (p) => (files.has(p) ? Buffer.from(files.get(p)) : null),
      sendFile: async (p, from) => {
        if (p !== LIST_FILE && host.sends.filter((x) => x !== LIST_FILE).length >= host.failAfter) throw new Error(`connection dropped sending ${p}`);
        host.started.push(p);
        if (host.delay) await host.delay(p);
        if (host.failOn?.(p)) throw new Error(`connection dropped sending ${p}`);
        host.sends.push(p);
        files.set(p, readFileSync(from, 'utf8'));
      },
      deleteFile: async (p) => {
        host.deletes.push(p);
        files.delete(p);
      },
      removeDir: async (d) => {
        if ([...files.keys()].some((p) => p.startsWith(`${d}/`))) throw new Error('not empty');
      },
    },
  };
  return host;
}

const quiet = { log: () => {} };
const tree = (host) => Object.fromEntries([...host.files].filter(([p]) => p !== LIST_FILE));

describe('upload', () => {
  it('dry-run sends and deletes nothing and writes no list', async () => {
    const dir = folder({ 'index.html': 'a', 'app.js': 'b' });
    const host = fakeHost({ 'old.js': 'x', [LIST_FILE]: JSON.stringify({ version: 1, files: { 'old.js': 'h' } }) });
    const counts = await upload({ ops: host.ops, dir, dryRun: true, ...quiet });
    expect(host.sends).toEqual([]);
    expect(host.deletes).toEqual([]);
    expect(host.files.get(LIST_FILE)).toContain('old.js');
    expect(counts.sent).toBe(0);
  });

  it('second run with no change sends nothing', async () => {
    const dir = folder({ 'index.html': 'a', 'app.js': 'b' });
    const host = fakeHost();
    await upload({ ops: host.ops, dir, ...quiet });
    host.sends.length = 0;
    const counts = await upload({ ops: host.ops, dir, ...quiet });
    expect(host.sends).toEqual([]);
    expect(counts).toEqual({ sent: 0, removed: 0, unchanged: 2 });
  });

  it('a run cut half-way, run again, finishes and the host ends up equal to the folder', async () => {
    const files = Object.fromEntries(Array.from({ length: 30 }, (_, i) => [`f${String(i).padStart(2, '0')}.js`, `c${i}`]));
    const dir = folder(files);
    const host = fakeHost();
    host.failAfter = 27;
    await expect(upload({ ops: host.ops, dir, ...quiet })).rejects.toThrow(/Stopped after 27 of 30/);
    expect(Object.keys(parseList(host.files.get(LIST_FILE)))).toHaveLength(27);
    host.failAfter = Number.POSITIVE_INFINITY;
    host.sends.length = 0;
    await upload({ ops: host.ops, dir, ...quiet });
    expect(host.sends.filter((p) => p !== LIST_FILE)).toHaveLength(3);
    expect(tree(host)).toEqual(files);
  });

  it('removes a file it sent earlier and the folder that empties, and nothing it never sent', async () => {
    const dir1 = folder({ 'index.html': 'a', 'old/x.js': 'b' });
    const host = fakeHost({ 'api/keep.php': 'secret' });
    await upload({ ops: host.ops, dir: dir1, ...quiet });
    const dir2 = folder({ 'index.html': 'a2' });
    const counts = await upload({ ops: host.ops, dir: dir2, ...quiet });
    expect(counts.removed).toBe(1);
    expect(host.deletes).toEqual(['old/x.js']);
    expect(host.files.get('api/keep.php')).toBe('secret');
    expect(parseList(host.files.get(LIST_FILE))).not.toHaveProperty(['old/x.js']);
  });

  it('the home target never sends or removes anything under api/ or server', async () => {
    const host = fakeHost({ 'api/keep.php': 'secret' });
    const dir = folder({ 'index.html': 'a' });
    await upload({ ops: host.ops, dir, refuse: ['server', 'api'], ...quiet });
    const withApi = folder({ 'index.html': 'a', 'api/x.php': 'evil' });
    await expect(upload({ ops: host.ops, dir: withApi, refuse: ['server', 'api'], ...quiet })).rejects.toThrow(/api/);
    const withServer = folder({ 'index.html': 'a', 'server/x.php': 'evil' });
    await expect(upload({ ops: host.ops, dir: withServer, refuse: ['server', 'api'], ...quiet })).rejects.toThrow(/server/);
    expect(host.files.get('api/keep.php')).toBe('secret');
    expect(host.deletes).toEqual([]);
    expect([...host.files.keys()].some((p) => p.startsWith('server/'))).toBe(false);
  });

  it('a never-delete target keeps old files and their list entries', async () => {
    const host = fakeHost();
    await upload({ ops: host.ops, dir: folder({ 'v1/w.js': 'a', 'index.json': 'i' }), neverDelete: true, ...quiet });
    await upload({ ops: host.ops, dir: folder({ 'v2/w.js': 'b', 'index.json': 'i2' }), neverDelete: true, ...quiet });
    expect(host.deletes).toEqual([]);
    expect(host.files.has('v1/w.js')).toBe(true);
    expect(parseList(host.files.get(LIST_FILE))).toHaveProperty(['v1/w.js']);
  });

  it('sends pages last and the list after them', async () => {
    const host = fakeHost();
    await upload({ ops: host.ops, dir: folder({ 'index.html': 'a', 'app.js': 'b' }), ...quiet });
    expect(host.sends).toEqual(['app.js', 'index.html', LIST_FILE]);
  });

  it('pages wait for every other file, even a slow one, and the service worker waits for the pages', async () => {
    const host = fakeHost();
    host.delay = (p) => (p === 'slow.js' ? new Promise((r) => setTimeout(r, 40)) : Promise.resolve());
    const dir = folder({ 'index.html': 'a', 'sw.js': 's', 'slow.js': 'x', 'b.js': 'y', 'c.js': 'z', 'd.js': 'w', 'manifest.webmanifest': 'm' });
    await upload({ ops: host.ops, dir, ...quiet });
    const at = (p) => host.sends.indexOf(p);
    for (const other of ['slow.js', 'b.js', 'c.js', 'd.js']) {
      expect(at(other)).toBeLessThan(at('index.html'));
      expect(at(other)).toBeLessThan(at('manifest.webmanifest'));
    }
    expect(at('index.html')).toBeLessThan(at('sw.js'));
    expect(at('manifest.webmanifest')).toBeLessThan(at('sw.js'));
    expect(host.started.indexOf('index.html')).toBeGreaterThan(host.sends.indexOf('slow.js'));
  });

  it('a late failure in the other files leaves the pages and the service worker unsent', async () => {
    const host = fakeHost();
    host.delay = (p) => (p === 'last.js' ? new Promise((r) => setTimeout(r, 40)) : Promise.resolve());
    host.failOn = (p) => p === 'last.js';
    const dir = folder({ 'index.html': 'a', 'sw.js': 's', 'last.js': 'x', 'b.js': 'y' });
    await expect(upload({ ops: host.ops, dir, ...quiet })).rejects.toThrow(/Stopped after/);
    expect(host.started).not.toContain('index.html');
    expect(host.started).not.toContain('sw.js');
  });

  it('a failure among the pages leaves the service worker unsent', async () => {
    const host = fakeHost();
    host.failOn = (p) => p === 'index.html';
    await expect(upload({ ops: host.ops, dir: folder({ 'index.html': 'a', 'sw.js': 's', 'b.js': 'y' }), ...quiet })).rejects.toThrow(/Stopped after/);
    expect(host.started).not.toContain('sw.js');
  });

  it('a cancelled confirmation sends nothing', async () => {
    const host = fakeHost();
    await expect(upload({ ops: host.ops, dir: folder({ 'a.js': 'x' }), confirm: async () => false, ...quiet })).rejects.toThrow(/Cancelled/);
    expect(host.sends).toEqual([]);
  });

  it('output of a whole run contains no password', async () => {
    const lines = [];
    const host = fakeHost();
    const failing = {
      ...host.ops,
      sendFile: async () => {
        throw new Error('curl failed [hidden]');
      },
    };
    const dir = folder({ 'a.js': 'x' });
    await upload({ ops: host.ops, dir, log: (l) => lines.push(l) });
    await upload({ ops: failing, dir: folder({ 'b.js': 'y' }), log: (l) => lines.push(l) }).catch((e) => lines.push(e.message));
    expect(lines.join('\n')).not.toMatch(/p4ss|password/i);
  });
});

/** One host with one login: each target sees only its own subfolder, as the real folder setting does. */
function scoped(host, prefix) {
  const at = (p) => (prefix ? `${prefix}/${p}` : p);
  const { files } = host;
  return {
    readFile: async (p) => (files.has(at(p)) ? Buffer.from(files.get(at(p))) : null),
    sendFile: async (p, from) => {
      files.set(at(p), readFileSync(from, 'utf8'));
      host.sends.push(at(p));
    },
    deleteFile: async (p) => {
      host.deletes.push(at(p));
      files.delete(at(p));
    },
    removeDir: async () => {},
  };
}
const options = (name) => {
  const t = TARGETS[name];
  return { refuse: t.refuse, ignore: t.ignore, neverDelete: t.neverDelete, protectList: { create: t.createHtaccess }, ...quiet };
};
const paths = (host) => [...host.files.keys()].sort();

describe('targets sharing one login', () => {
  it('each target writes only inside its own folder and keeps its own list', async () => {
    const host = fakeHost();
    const homeDir = folder({ 'index.html': 'h', 'app.js': 'a', '.htaccess': 'RewriteEngine On\n' });
    const widgetsDir = folder({ 'store.json': '{}', '.htaccess': '# w\n', 'README.md': 'not sent' });
    const apiDir = folder({ 'index.php': 'p', 'config.php': 'c' });
    await upload({ ops: scoped(host, ''), dir: homeDir, ...options('home') });
    await upload({ ops: scoped(host, 'widgets'), dir: widgetsDir, ...options('widgets') });
    await upload({ ops: scoped(host, 'api'), dir: apiDir, ...options('api') });
    expect(paths(host)).toEqual(
      [
        '.fnx-upload.json',
        '.htaccess',
        'api/.fnx-upload.json',
        'api/.htaccess',
        'api/config.php',
        'api/index.php',
        'app.js',
        'index.html',
        'widgets/.fnx-upload.json',
        'widgets/.htaccess',
        'widgets/store.json',
      ].sort(),
    );
    expect(Object.keys(parseList(host.files.get('.fnx-upload.json')))).toEqual(expect.not.arrayContaining(['widgets/store.json', 'api/index.php']));
  });

  it("removing a file from one target never removes another target's file", async () => {
    const host = fakeHost();
    const first = folder({ 'old.js': '1', 'keep.js': '2', '.htaccess': 'x\n' });
    await upload({ ops: scoped(host, 'api'), dir: first, ...options('api') });
    await upload({ ops: scoped(host, 'widgets'), dir: folder({ 'old.js': 'w', '.htaccess': 'x\n' }), ...options('widgets') });
    await upload({ ops: scoped(host, 'api'), dir: folder({ 'keep.js': '2', '.htaccess': 'x\n' }), ...options('api') });
    expect(host.files.has('api/old.js')).toBe(false);
    expect(host.files.get('widgets/old.js')).toBe('w');
  });

  it('the home folder never sends server, api or widgets', async () => {
    for (const top of ['server', 'api', 'widgets']) {
      const host = fakeHost();
      await expect(upload({ ops: scoped(host, ''), dir: folder({ 'index.html': 'x', [`${top}/a.php`]: 'x' }), ...options('home') })).rejects.toThrow(
        `"${top}"`,
      );
      expect(host.sends).toEqual([]);
    }
  });

  it('the widgets target removes nothing, however the folder changes', async () => {
    const host = fakeHost();
    await upload({ ops: scoped(host, 'widgets'), dir: folder({ 'a.js': '1', 'b.js': '2', '.htaccess': 'x\n' }), ...options('widgets') });
    await upload({ ops: scoped(host, 'widgets'), dir: folder({ 'a.js': '1', '.htaccess': 'x\n' }), ...options('widgets') });
    expect(host.deletes).toEqual([]);
    expect(host.files.has('widgets/b.js')).toBe(true);
  });
});

describe('stats and data', () => {
  it('a file written on the host by its program survives, and a file we sent is the only one removed', async () => {
    for (const name of ['stats', 'data']) {
      const host = fakeHost({ 'tmp/cache.bin': 'program', 'config/config.ini.php': 'program' });
      await upload({ ops: scoped(host, ''), dir: folder({ 'index.php': '1', 'old.php': '2', '.htaccess': 'x\n' }), ...options(name) });
      await upload({ ops: scoped(host, ''), dir: folder({ 'index.php': '1', '.htaccess': 'x\n' }), ...options(name) });
      expect(host.deletes).toEqual(['old.php']);
      expect(host.files.get('tmp/cache.bin')).toBe('program');
      expect(host.files.get('config/config.ini.php')).toBe('program');
    }
  });
});

describe('the list file is not readable from the web', () => {
  it('a folder with an .htaccess gets the rule appended, and the next run sees it unchanged', async () => {
    const host = fakeHost();
    const dir = folder({ 'a.js': '1', '.htaccess': 'Options -Indexes\n' });
    await upload({ ops: host.ops, dir, protectList: { create: false }, ...quiet });
    expect(host.files.get('.htaccess')).toBe(`Options -Indexes\n\n${GUARD}`);
    expect(readFileSync(join(dir, '.htaccess'), 'utf8')).toBe('Options -Indexes\n');
    host.sends.length = 0;
    const counts = await upload({ ops: host.ops, dir, protectList: { create: false }, ...quiet });
    expect(counts.sent).toBe(0);
  });

  it('the guard refuses the list file and the .part copy made while it is saved, in both forms', () => {
    const rule = GUARD.match(/RewriteRule (\S+) - \[F,L\]/)?.[1] ?? '$^';
    const match = GUARD.match(/<FilesMatch "([^"]+)">/)?.[1] ?? '$^';
    for (const pattern of [new RegExp(rule), new RegExp(match)]) {
      for (const name of [LIST_FILE, `${LIST_FILE}.part`]) expect(pattern.test(name), name).toBe(true);
      expect(pattern.test(`${LIST_FILE}.part2`)).toBe(false);
      expect(pattern.test('x.json')).toBe(false);
    }
    expect(new RegExp(rule).test(`sub/${LIST_FILE}.part`)).toBe(true);
  });

  it('a folder whose .htaccess only mentions the list file by name still gets the rule', async () => {
    const host = fakeHost();
    await upload({ ops: host.ops, dir: folder({ '.htaccess': `# ${LIST_FILE} is private\n` }), protectList: { create: true }, ...quiet });
    expect(host.files.get('.htaccess')).toContain(GUARD);
  });

  it('a folder whose .htaccess already holds the rule is sent as it is', async () => {
    const host = fakeHost();
    await upload({
      ops: host.ops,
      dir: folder({ '.htaccess': `Options -Indexes\n\n${GUARD}` }),
      protectList: { create: true },
      ...quiet,
    });
    expect(host.files.get('.htaccess')).toBe(`Options -Indexes\n\n${GUARD}`);
  });

  it('a folder with no .htaccess gets one where the target creates it, and none where it does not', async () => {
    const made = fakeHost();
    await upload({ ops: made.ops, dir: folder({ 'a.js': '1' }), protectList: { create: true }, ...quiet });
    expect(made.files.get('.htaccess')).toBe(GUARD);
    const bare = fakeHost();
    await upload({ ops: bare.ops, dir: folder({ 'a.js': '1' }), protectList: { create: false }, ...quiet });
    expect(bare.files.has('.htaccess')).toBe(false);
  });

  it('all six targets ask for the protection or send a folder that has it', () => {
    expect(Object.keys(TARGETS).sort()).toEqual(['api', 'data', 'home', 'local', 'stats', 'widgets']);
    expect(readFileSync(`${TARGETS.widgets.source}/.htaccess`, 'utf8')).toContain(LIST_FILE);
    for (const name of Object.keys(TARGETS)) if (name !== 'widgets') expect(TARGETS[name].createHtaccess).toBe(true);
  });
});

describe('copies of the home build', () => {
  it('keeps the newest three and skips a folder identical to the newest', () => {
    const root = mkdtempSync(join(tmpdir(), 'fnx-copies-'));
    temps.push(root);
    let t = 0;
    const now = () => new Date(Date.UTC(2026, 11, 1, 0, 0, t++));
    const dist = (text) => join(folder({ 'dist/index.html': text }), 'dist');
    for (const text of ['1', '2', '3', '4']) expect(keepCopy('home', dist(text), { root, now })).not.toBeNull();
    expect(keepCopy('home', dist('4'), { root, now })).toBeNull();
    const kept = listCopies('home', root);
    expect(kept).toHaveLength(3);
    expect(readFileSync(join(root, 'home', kept[0], 'dist', 'index.html'), 'utf8')).toBe('4');
    expect(readFileSync(join(root, 'home', kept[2], 'dist', 'index.html'), 'utf8')).toBe('2');
  });

  it('the copy is made after the confirmation and not on a dry run', async () => {
    const order = [];
    const host = fakeHost();
    const ops = {
      ...host.ops,
      sendFile: async (p, f) => {
        order.push(`send ${p}`);
        return host.ops.sendFile(p, f);
      },
    };
    const dir = folder({ 'a.js': '1' });
    await upload({ ops, dir, dryRun: true, beforeSend: () => order.push('copy'), ...quiet });
    await expect(upload({ ops, dir, confirm: async () => false, beforeSend: () => order.push('copy'), ...quiet })).rejects.toThrow();
    expect(order).toEqual([]);
    await upload({ ops, dir, beforeSend: () => order.push('copy'), ...quiet });
    expect(order[0]).toBe('copy');
  });
});

describe('the api upload order, file mode and build folder', () => {
  const files = { '.htaccess': 'Options -Indexes\n', 'config.php': '<?php', 'a/index.php': '<?php', 'b/index.php': '<?php' };

  it('sends .htaccess alone before any other file', async () => {
    const host = fakeHost();
    await upload({ ops: host.ops, dir: folder(files), htaccessFirst: true, ...quiet });
    expect(host.sends[0]).toBe('.htaccess');
    expect(host.sends).toHaveLength(5);
  });

  it('sends the .htaccess of every folder before any other file, the top one first', async () => {
    const host = fakeHost();
    const nested = { 'a.js': 'a', 'storage/data/app.sqlite': 'd', 'storage/data/.htaccess': 'deny', 'config/.htaccess': 'deny', '.htaccess': 'top' };
    await upload({ ops: host.ops, dir: folder(nested), htaccessFirst: true, ...quiet });
    expect(host.sends.slice(0, 3)).toEqual(['.htaccess', 'config/.htaccess', 'storage/data/.htaccess']);
    expect(TARGETS.data.htaccessFirst).toBe(true);
  });

  it('sets mode 600 on config.php and says when the host would not', async () => {
    const modes = [];
    const host = fakeHost();
    host.ops.setMode = async (path, mode) => {
      modes.push([path, mode]);
      return false;
    };
    const lines = [];
    await upload({ ops: host.ops, dir: folder(files), secretFiles: ['config.php'], log: (l) => lines.push(l) });
    expect(modes).toEqual([['config.php', '600']]);
    expect(lines.join('\n')).toContain('did not allow SITE CHMOD');
  });

  it('runs the lock step by itself when the host refused SITE CHMOD for config.php', async () => {
    const host = fakeHost();
    host.ops.setMode = async () => false;
    const lines = [];
    const locked = [];
    await upload({
      ops: host.ops,
      dir: folder(files),
      secretFiles: ['config.php'],
      onModeRefused: async (paths) => {
        locked.push(paths);
      },
      log: (l) => lines.push(l),
    });
    expect(locked).toEqual([['config.php']]);
    expect(lines.join('\n')).not.toContain('!!!');
  });

  it('does not run the lock step when the host accepted the mode, or config.php was not sent', async () => {
    const locked = [];
    const onModeRefused = async () => locked.push(1);
    const accepting = fakeHost();
    accepting.ops.setMode = async () => true;
    await upload({ ops: accepting.ops, dir: folder(files), secretFiles: ['config.php'], onModeRefused, ...quiet });
    const refusing = fakeHost();
    refusing.ops.setMode = async () => false;
    await upload({ ops: refusing.ops, dir: folder({ 'a/index.php': '<?php' }), secretFiles: ['config.php'], onModeRefused, ...quiet });
    expect(locked).toEqual([]);
  });

  it('says loudly to run the lock command when the lock step fails', async () => {
    const host = fakeHost();
    host.ops.setMode = async () => false;
    const lines = [];
    const counts = await upload({
      ops: host.ops,
      dir: folder(files),
      secretFiles: ['config.php'],
      onModeRefused: async () => {
        throw new Error('config.php is at mode 644');
      },
      log: (l) => lines.push(l),
    });
    expect(counts.sent).toBe(4);
    const loud = lines.find((l) => l.startsWith('!!!'));
    expect(loud).toContain('config.php IS NOT LOCKED');
    expect(loud).toContain('npm run host:check -- lock');
  });

  it('checkLocked accepts only a config.php at 600 that the server can read', () => {
    expect(() => checkLocked({ found: true, owned: true, changed: true, mode: '600', readable: true })).not.toThrow();
    for (const bad of [
      { found: false },
      { found: true, owned: false },
      { found: true, owned: true, changed: false, mode: '644', readable: true },
      { found: true, owned: true, changed: true, mode: '600', readable: false },
    ]) {
      expect(() => checkLocked(bad)).toThrow();
    }
  });

  it('the api target asks for all three, and ignores the build mark', () => {
    expect(TARGETS.api).toMatchObject({ htaccessFirst: true, secretFiles: ['config.php'], deleteSourceAfter: true });
    expect(TARGETS.api.ignore).toContain('.fnx-server-build');
  });
});

describe('old files stay a while', () => {
  const day = (n) => () => new Date(Date.UTC(2026, 11, n));
  const keep = { keepOld: 'assets' };
  const first = { 'index.html': 'a', 'assets/old.js': 'o', 'assets/keep.js': 'k', 'page.php': 'p', '.htaccess': 'x\n' };
  const second = { 'index.html': 'a2', 'assets/keep.js': 'k', '.htaccess': 'x\n' };

  it('a file under assets that left the build stays, with its date, and a fixed-name file is removed at once', async () => {
    const host = fakeHost();
    await upload({ ops: host.ops, dir: folder(first), ...keep, now: day(1), ...quiet });
    await upload({ ops: host.ops, dir: folder(second), ...keep, now: day(2), ...quiet });
    expect(host.deletes).toEqual(['page.php']);
    expect(host.files.has('assets/old.js')).toBe(true);
    expect(JSON.parse(host.files.get(LIST_FILE)).gone).toEqual({ 'assets/old.js': '2026-12-02' });
    expect(parseList(host.files.get(LIST_FILE))).toHaveProperty(['assets/old.js']);
  });

  it('is deleted by the first upload 14 days after it left, not before', async () => {
    const host = fakeHost();
    await upload({ ops: host.ops, dir: folder(first), ...keep, now: day(1), ...quiet });
    await upload({ ops: host.ops, dir: folder(second), ...keep, now: day(2), ...quiet });
    await upload({ ops: host.ops, dir: folder(second), ...keep, now: day(15), ...quiet });
    expect(host.files.has('assets/old.js')).toBe(true);
    await upload({ ops: host.ops, dir: folder(second), ...keep, now: day(16), ...quiet });
    expect(host.files.has('assets/old.js')).toBe(false);
    expect(JSON.parse(host.files.get(LIST_FILE)).gone).toBeUndefined();
  });

  it('a file that comes back loses its note', async () => {
    const host = fakeHost();
    await upload({ ops: host.ops, dir: folder(first), ...keep, now: day(1), ...quiet });
    await upload({ ops: host.ops, dir: folder(second), ...keep, now: day(2), ...quiet });
    await upload({ ops: host.ops, dir: folder(first), ...keep, now: day(3), ...quiet });
    expect(JSON.parse(host.files.get(LIST_FILE)).gone).toBeUndefined();
    await upload({ ops: host.ops, dir: folder(first), ...keep, now: day(30), ...quiet });
    expect(host.files.has('assets/old.js')).toBe(true);
  });

  it('reads a host list that has no dates', async () => {
    const host = fakeHost({ 'assets/old.js': 'o', [LIST_FILE]: JSON.stringify({ version: 1, files: { 'assets/old.js': 'h', 'index.html': 'h' } }) });
    await upload({ ops: host.ops, dir: folder({ 'index.html': 'a' }), ...keep, now: day(5), ...quiet });
    expect(host.files.has('assets/old.js')).toBe(true);
    expect(JSON.parse(host.files.get(LIST_FILE)).gone).toEqual({ 'assets/old.js': '2026-12-05' });
  });

  it('a target that does not keep old files removes them at once', async () => {
    const host = fakeHost();
    await upload({ ops: host.ops, dir: folder(first), now: day(1), ...quiet });
    await upload({ ops: host.ops, dir: folder(second), now: day(2), ...quiet });
    expect(host.files.has('assets/old.js')).toBe(false);
  });

  it('only the home and local targets keep old files: home the assets, local every file but pages, workers, .htaccess and .php', () => {
    expect(Object.keys(TARGETS).filter((n) => TARGETS[n].keepOld)).toEqual(['local', 'home']);
    expect(TARGETS.local.keepOld).toBe('all');
    expect(TARGETS.home.keepOld).toBe('assets');
  });

  it('a file that comes back changed is sent again, loses its note and keeps its new content', async () => {
    const host = fakeHost();
    const dir = (text) => folder({ 'index.html': 'a', 'assets/old.js': text });
    await upload({ ops: host.ops, dir: dir('v1'), ...keep, now: day(1), ...quiet });
    await upload({ ops: host.ops, dir: folder({ 'index.html': 'a' }), ...keep, now: day(2), ...quiet });
    expect(JSON.parse(host.files.get(LIST_FILE)).gone).toEqual({ 'assets/old.js': '2026-12-02' });
    host.sends.length = 0;
    await upload({ ops: host.ops, dir: dir('v2'), ...keep, now: day(3), ...quiet });
    expect(host.sends).toContain('assets/old.js');
    expect(host.files.get('assets/old.js')).toBe('v2');
    expect(JSON.parse(host.files.get(LIST_FILE)).gone).toBeUndefined();
    host.deletes.length = 0;
    await upload({ ops: host.ops, dir: dir('v2'), ...keep, now: day(40), ...quiet });
    expect(host.deletes).toEqual([]);
    expect(host.files.get('assets/old.js')).toBe('v2');
  });

  it('a run cut during removal keeps the list true, and the same command finishes the removal', async () => {
    const host = fakeHost();
    const old = Object.fromEntries(Array.from({ length: 6 }, (_, i) => [`old/f${i}.js`, `c${i}`]));
    await upload({ ops: host.ops, dir: folder({ 'index.html': 'a', ...old }), ...quiet });
    const deleteFile = host.ops.deleteFile;
    let allowed = 2;
    host.ops.deleteFile = async (p) => {
      if (allowed-- <= 0) throw new Error(`connection dropped removing ${p}`);
      await deleteFile(p);
    };
    const dir = folder({ 'index.html': 'a' });
    await expect(upload({ ops: host.ops, dir, ...quiet })).rejects.toThrow(/Stopped after removing 2 of 6 files/);
    const listed = Object.keys(parseList(host.files.get(LIST_FILE))).filter((p) => p.startsWith('old/'));
    expect(listed.sort()).toEqual([...host.files.keys()].filter((p) => p.startsWith('old/')).sort());
    expect(listed).toHaveLength(4);
    host.ops.deleteFile = deleteFile;
    await upload({ ops: host.ops, dir, ...quiet });
    expect(tree(host)).toEqual({ 'index.html': 'a' });
    expect(Object.keys(parseList(host.files.get(LIST_FILE)))).toEqual(['index.html']);
  });

  it('a local run keeps files in other folders 14 days and removes a page and an .htaccess at once', async () => {
    const host = fakeHost();
    const first = { 'index.html': 'a', 'static/h.js': 'x', 'docs/old.html': 'p', 'x/sw.js': 's', 'x/.htaccess': 'r' };
    await upload({ ops: host.ops, dir: folder(first), keepOld: 'all', now: day(1), ...quiet });
    await upload({ ops: host.ops, dir: folder({ 'index.html': 'a' }), keepOld: 'all', now: day(2), ...quiet });
    expect(host.deletes.sort()).toEqual(['docs/old.html', 'x/.htaccess', 'x/sw.js']);
    expect(host.files.has('static/h.js')).toBe(true);
    await upload({ ops: host.ops, dir: folder({ 'index.html': 'a' }), keepOld: 'all', now: day(16), ...quiet });
    expect(host.files.has('static/h.js')).toBe(false);
  });
});

describe('an .htaccess already on the host', () => {
  const message = /already has an \.htaccess that this tool did not send/;

  it('a target that creates one stops, on a dry run too, when the host has one the tool never sent', async () => {
    for (const dryRun of [false, true]) {
      const host = fakeHost({ '.htaccess': 'their rules\n' });
      await expect(upload({ ops: host.ops, dir: folder({ 'a.js': '1' }), protectList: { create: true }, dryRun, ...quiet })).rejects.toThrow(message);
      expect(host.sends).toEqual([]);
      expect(host.files.get('.htaccess')).toBe('their rules\n');
    }
  });

  it('replaces one the tool sent itself, and one in a folder that has its own', async () => {
    const host = fakeHost();
    await upload({ ops: host.ops, dir: folder({ 'a.js': '1' }), protectList: { create: true }, ...quiet });
    await upload({ ops: host.ops, dir: folder({ 'a.js': '2' }), protectList: { create: true }, ...quiet });
    const own = fakeHost({ '.htaccess': 'old\n' });
    await upload({ ops: own.ops, dir: folder({ 'a.js': '1', '.htaccess': 'mine\n' }), protectList: { create: true }, ...quiet });
    expect(own.files.get('.htaccess')).toContain('mine');
  });
});
