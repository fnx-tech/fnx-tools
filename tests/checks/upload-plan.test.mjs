// The comparing logic of the upload: what to send, what to remove, in what order.
import { describe, expect, it } from 'vitest';
import { LIST_FILE, parseList, parseListFull, planUpload, sendGroup, serializeList } from '../../scripts/lib/upload-plan.mjs';

describe('planUpload', () => {
  it('sends only changed and new files', () => {
    const plan = planUpload({ local: { 'a.js': '1', 'b.js': '2x', 'c.js': '3' }, remote: { 'a.js': '1', 'b.js': '2' } });
    expect(plan.send.map((f) => f.path)).toEqual(['b.js', 'c.js']);
    expect(plan.unchanged).toEqual(['a.js']);
  });

  it('removes only files the host list named', () => {
    // api/x.php is on the host but not in its list, so it is not in the plan at all
    const plan = planUpload({ local: { 'new.js': '1' }, remote: { 'old.js': '9', 'new.js': '1' } });
    expect(plan.remove).toEqual(['old.js']);
  });

  it('sends other files, then pages, then the service worker', () => {
    const plan = planUpload({ local: { 'sw.js': '1', 'index.html': '2', 'a.js': '3', 'tools.json': '4' }, remote: null });
    expect(plan.send.map((f) => f.path)).toEqual(['a.js', 'index.html', 'tools.json', 'sw.js']);
    expect(plan.send.map((f) => sendGroup(f.path))).toEqual([0, 1, 1, 2]);
  });

  it('keeps an assets file that left, notes the date, and removes it 14 days later', () => {
    const local = { 'index.html': '1' };
    const remote = { 'index.html': '1', 'assets/a.js': '2', 'page.php': '3' };
    const first = planUpload({ local, remote, keepOld: 'assets', today: '2026-12-01' });
    expect(first.remove).toEqual(['page.php']);
    expect(first.kept).toEqual(['assets/a.js']);
    expect(first.gone).toEqual({ 'assets/a.js': '2026-12-01' });
    expect(planUpload({ local, remote, keepOld: 'assets', gone: first.gone, today: '2026-12-14' }).remove).toEqual(['page.php']);
    expect(planUpload({ local, remote, keepOld: 'assets', gone: first.gone, today: '2026-12-15' }).remove).toEqual(['assets/a.js', 'page.php']);
  });

  it('sends every .html file, the manifests and tools.json as pages, and every service worker name last of all, at any depth', () => {
    const plan = planUpload({
      local: {
        'a.js': '1',
        'docs/about.html': '2',
        'manifest.json': '3',
        'manifest.webmanifest': '4',
        'tools.json': '5',
        'app/service-worker.js': '6',
        'serviceworker.js': '7',
        'x/sw.js': '8',
        'other.json': '9',
      },
      remote: null,
    });
    const groups = Object.fromEntries(plan.send.map((f) => [f.path, sendGroup(f.path)]));
    expect(groups).toEqual({
      'a.js': 0,
      'other.json': 0,
      'docs/about.html': 1,
      'manifest.json': 1,
      'manifest.webmanifest': 1,
      'tools.json': 1,
      'app/service-worker.js': 2,
      'serviceworker.js': 2,
      'x/sw.js': 2,
    });
    expect(plan.send.map((f) => f.path)).toEqual([...plan.send.map((f) => f.path)].sort((a, b) => groups[a] - groups[b] || a.localeCompare(b)));
  });

  it("with keepOld 'all' every file that left stays 14 days except pages, service workers, .htaccess and .php, which go at once", () => {
    const local = { 'index.html': '1' };
    const remote = {
      'index.html': '1',
      'static/a.js': '2',
      'c/b.css': '3',
      'dist/d.png': '4',
      'old/page.html': '5',
      'manifest.json': '6',
      'sub/service-worker.js': '7',
      'sub/.htaccess': '8',
      'api/x.php': '9',
    };
    const first = planUpload({ local, remote, keepOld: 'all', today: '2026-12-01' });
    expect(first.remove).toEqual(['api/x.php', 'manifest.json', 'old/page.html', 'sub/.htaccess', 'sub/service-worker.js']);
    expect(first.kept).toEqual(['c/b.css', 'dist/d.png', 'static/a.js']);
    expect(first.gone).toEqual({ 'c/b.css': '2026-12-01', 'dist/d.png': '2026-12-01', 'static/a.js': '2026-12-01' });
    expect(planUpload({ local, remote, keepOld: 'all', gone: first.gone, today: '2026-12-15' }).kept).toEqual([]);
  });

  it('a nested assets folder counts, a file merely named assets does not', () => {
    const plan = planUpload({
      local: { 'i.html': '1' },
      remote: { 'x/assets/a.js': '1', assets: '2', 'assetsx/b.js': '3' },
      keepOld: 'assets',
      today: '2026-12-01',
    });
    expect(plan.kept).toEqual(['x/assets/a.js']);
    expect(plan.remove).toEqual(['assets', 'assetsx/b.js']);
  });

  it('sends pages after assets, list file last', () => {
    const plan = planUpload({
      local: { 'index.html': '1', 'tools.json': '2', 'z/app.js': '3', 'a/index.html': '4', 'sw.js': '5', 'b.css': '6' },
      remote: null,
    });
    const paths = plan.send.map((f) => f.path);
    expect(paths.slice(0, 2)).toEqual(['b.css', 'z/app.js']);
    expect(paths.slice(2).sort()).toEqual(['a/index.html', 'index.html', 'sw.js', 'tools.json']);
    expect(paths).not.toContain(LIST_FILE);
  });

  it('stops on an empty local folder', () => {
    expect(() => planUpload({ local: {}, remote: { 'a.js': '1' } })).toThrow(/empty/);
  });

  it('stops when a refused name is at the top level', () => {
    expect(() => planUpload({ local: { 'server/x.php': '1', 'index.html': '2' }, remote: null, refuse: ['server'] })).toThrow(/server/);
    expect(() => planUpload({ local: { 'deep/server/x.php': '1' }, remote: null, refuse: ['server'] })).not.toThrow();
  });

  it('no host list: sends all, removes none', () => {
    const plan = planUpload({ local: { 'a.js': '1', 'b.js': '2' }, remote: null });
    expect(plan.send).toHaveLength(2);
    expect(plan.remove).toEqual([]);
  });

  it('a never-delete target removes nothing', () => {
    expect(planUpload({ local: { 'a.js': '1' }, remote: { 'a.js': '1', 'old.js': '2' }, neverDelete: true }).remove).toEqual([]);
  });

  it('refuses paths that leave the folder', () => {
    expect(() => planUpload({ local: { '../x': '1' }, remote: null })).toThrow(/Refusing/);
    expect(() => planUpload({ local: { '/x': '1' }, remote: null })).toThrow(/Refusing/);
  });

  it('refuses a host list that names a path outside the folder', () => {
    expect(() => parseList(serializeList({ '../x': 'h' }))).toThrow(/Refusing/);
  });
});

describe('the host list', () => {
  it('round-trips', () => {
    expect(parseList(serializeList({ 'b.js': '2', 'a.js': '1' }))).toEqual({ 'a.js': '1', 'b.js': '2' });
  });

  it('round-trips the dates and reads a list without them', () => {
    const text = serializeList({ 'assets/a.js': '1' }, { 'assets/a.js': '2026-12-01' });
    expect(parseListFull(text)).toEqual({ files: { 'assets/a.js': '1' }, gone: { 'assets/a.js': '2026-12-01' } });
    expect(parseListFull(serializeList({ 'a.js': '1' })).gone).toEqual({});
    expect(() => parseListFull('{"files":{},"gone":{"a.js":"yesterday"}}')).toThrow(/bad date/);
  });

  it('rejects text that is not a list', () => {
    expect(() => parseList('nope')).toThrow(/not valid JSON/);
    expect(() => parseList('{}')).toThrow(/no "files"/);
  });
});

describe('folders the host writes in', () => {
  const sendOnce = ['config', 'storage'];
  it('are sent the first time, then neither overwritten nor removed, while the program around them is updated', () => {
    const first = { 'index.php': 'a', 'old.php': 'a', 'config/config.php': 'a', 'storage/data/x.sqlite': 'a' };
    expect(planUpload({ local: first, remote: null, sendOnce }).send).toHaveLength(4);
    const next = planUpload({ local: { 'index.php': 'b', 'config/config.php': 'b' }, remote: first, sendOnce });
    expect(next.send.map((file) => file.path)).toEqual(['index.php']);
    expect(next.remove).toEqual(['old.php']);
  });
});
