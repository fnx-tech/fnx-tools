// The build steps: what reaches dist/, how our patches apply, and the server settings written for each tool.
import { execSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { scan } from '../../scripts/lib/scan.mjs';
import {
  applyPatches,
  buildOurs,
  COMPRESSED_TYPES,
  copyNotices,
  fetchCommit,
  htaccess,
  listFiles,
  nginxConf,
  publish,
  ROOT_HEADERS,
  ROOT_HTACCESS,
  ROOT_NGINX_CONF,
} from '../../scripts/lib/steps.mjs';
import { CACHE_DIR, checkTool } from '../../scripts/lib/tools.mjs';

// work inside .cache/ so the patch test runs where real builds do: inside this repo
mkdirSync(CACHE_DIR, { recursive: true });
const temps = [];
const temp = () => {
  const dir = mkdtempSync(join(CACHE_DIR, 'test-'));
  temps.push(dir);
  return dir;
};
const write = (dir, rel, text = 'x') => {
  mkdirSync(join(dir, ...rel.split('/').slice(0, -1)), { recursive: true });
  writeFileSync(join(dir, ...rel.split('/')), text);
};
afterEach(() => {
  for (const d of temps.splice(0)) rmSync(d, { recursive: true, force: true });
});

describe('publish', () => {
  it('copies only what include names, never exclude or .git', () => {
    const from = temp();
    for (const f of ['index.html', 'dist/bundle.js', 'images/a.png', 'src/js/libs/gifjs/gif.worker.js', 'src/js/app.js', '.git/HEAD', 'images/secret/b.png'])
      write(from, f);
    const to = join(temp(), 'out');
    publish('t', from, to, { include: ['index.html', 'dist', 'images', 'src/js/libs/gifjs'], exclude: ['images/secret'] });
    expect(listFiles(to).sort()).toEqual(['dist/bundle.js', 'images/a.png', 'index.html', 'src/js/libs/gifjs/gif.worker.js']);
  });

  it('copies the entry page to index.html, and stops when it is missing', () => {
    const from = temp();
    write(from, 'CyberChef_v1.html', 'page');
    const to = join(temp(), 'out');
    publish('t', from, to, { entry: 'CyberChef_v1.html' });
    expect(readFileSync(join(to, 'index.html'), 'utf8')).toBe('page');
    expect(() => publish('t', from, to, { entry: 'missing.html' })).toThrow(/entry page missing.html/);
  });
});

describe('fetchCommit', () => {
  it('tries 3 times, then names the tool, the commit and the repository', () => {
    const dir = join(temp(), 'src');
    expect(() => fetchCommit('t', 'file:///no/such/repo', 'a'.repeat(40), dir)).toThrow(
      /t: could not fetch a{40} from file:\/\/\/no\/such\/repo after 3 tries/,
    );
  });
});

describe('fetchCommit reuse', () => {
  it('resets an existing checkout of the same commit without fetching, keeping ignored folders but not the old build', () => {
    const upstream = temp();
    const sh = (cmd, cwd) => execSync(cmd, { cwd, stdio: 'pipe' }).toString().trim();
    sh('git init -q && git config user.email t@t && git config user.name t', upstream);
    write(upstream, 'a.txt', 'original');
    write(upstream, '.gitignore', 'node_modules/\nbuild/');
    sh('git add -A && git commit -q -m one', upstream);
    const commit = sh('git rev-parse HEAD', upstream);
    const dir = join(temp(), 'src');
    fetchCommit('t', `file://${upstream}`, commit, dir);
    write(dir, 'a.txt', 'patched');
    write(dir, 'new-from-patch.txt');
    write(dir, 'node_modules/kept.js');
    write(dir, 'build/old-hash.js');
    rmSync(upstream, { recursive: true, force: true }); // a second fetch would now fail
    fetchCommit('t', `file://${upstream}`, commit, dir, 'build');
    expect(readFileSync(join(dir, 'a.txt'), 'utf8')).toBe('original');
    expect(
      listFiles(dir)
        .filter((f) => !f.startsWith('.git/'))
        .sort(),
    ).toEqual(['.gitignore', 'a.txt', 'node_modules/kept.js']);
  });
});

describe('copyNotices', () => {
  it('ships license files from outside the deployed folder, and stops when one is missing', () => {
    const from = temp();
    write(from, 'LICENSE', 'MIT');
    write(from, 'docs/THIRD_PARTY.md', 'libs');
    const to = temp();
    copyNotices('t', from, to, ['LICENSE', 'docs/THIRD_PARTY.md']);
    expect(listFiles(to).sort()).toEqual(['LICENSE', 'THIRD_PARTY.md']);
    expect(() => copyNotices('t', from, to, ['COPYING'])).toThrow(/COPYING is not in the upstream/);
  });
});

describe('applyPatches', () => {
  const patch = ['--- a/js/PreConfig.js', '+++ b/js/PreConfig.js', '@@ -1 +1,2 @@', ' one', '+two', ''].join('\n');

  it('applies a patch relative to the unpacked folder, even inside this repo', () => {
    const dir = temp();
    write(dir, 'js/PreConfig.js', 'one\n');
    const p = join(temp(), '001.patch');
    writeFileSync(p, patch);
    applyPatches('t', dir, [p]);
    expect(readFileSync(join(dir, 'js', 'PreConfig.js'), 'utf8')).toBe('one\ntwo\n');
  });

  it('names the patch and the fix when it does not apply', () => {
    const dir = temp();
    write(dir, 'js/PreConfig.js', 'other\n');
    const p = join(temp(), '001-x.patch');
    writeFileSync(p, patch);
    expect(() => applyPatches('t', dir, [p])).toThrow(/001-x.patch does not apply.*Remake it/s);
  });
});

describe('server settings', () => {
  const tool = { id: 'squoosh', serve: { headers: { 'Cross-Origin-Opener-Policy': 'same-origin' }, spa: true } };

  it('writes the same headers and fallback for Apache and nginx', () => {
    expect(htaccess(tool)).toContain('Header always set Cross-Origin-Opener-Policy "same-origin"');
    expect(htaccess(tool)).toContain('RewriteRule . /squoosh/index.html [L]');
    expect(nginxConf(tool)).toContain('add_header Cross-Origin-Opener-Policy "same-origin" always;');
    expect(nginxConf(tool)).toContain('try_files $uri $uri/ /squoosh/index.html;');
  });

  it('serves files only when nothing is set', () => {
    expect(htaccess({ id: 'x' })).not.toMatch(/Header|Rewrite/);
    expect(nginxConf({ id: 'x' })).toContain('try_files $uri $uri/ =404;');
  });
});

describe('root server settings', () => {
  const nginxText = readFileSync(join(import.meta.dirname, '..', '..', 'docker', 'nginx.conf'), 'utf8');
  const nginxTypes =
    nginxText
      .match(/^\s*gzip_types\s+([^;]+);/m)?.[1]
      .trim()
      .split(/\s+/) ?? [];
  const apacheTypes =
    ROOT_HTACCESS.match(/<IfModule mod_deflate\.c>[\s\S]*?DEFLATE ([^\n]+)\n/)?.[1]
      .trim()
      .split(/\s+/) ?? [];
  const notCompressed = [
    'image/png',
    'image/jpeg',
    'font/woff2',
    'application/zip',
    'application/gzip',
    'application/x-gzip',
    'application/x-brotli',
    'application/pdf',
  ];

  it('root htaccess lets only fnx.tools read tools.json', () => {
    const block = ROOT_HTACCESS.match(/<FilesMatch "\^tools\\\.json\$">([\s\S]*?)<\/FilesMatch>/)?.[1] ?? '';
    expect(block).toContain('Header always set Access-Control-Allow-Origin "https://fnx.tools"');
    expect(ROOT_HTACCESS.match(/Access-Control-Allow-Origin/g)).toHaveLength(1);
    expect(ROOT_HTACCESS).not.toMatch(/Access-Control-Allow-Origin\s+"\*"/);
    expect(ROOT_HTACCESS).toMatch(/<IfModule mod_headers\.c>\s*<FilesMatch "\^tools/);
  });

  it('root nginx file lets only fnx.tools read tools.json', () => {
    expect(ROOT_NGINX_CONF).toContain('location = /tools.json {');
    expect(ROOT_NGINX_CONF).toContain('add_header Access-Control-Allow-Origin "https://fnx.tools" always;');
    expect(ROOT_NGINX_CONF).toContain('try_files $uri =404;');
    expect(ROOT_NGINX_CONF.match(/location /g)).toHaveLength(2);
    expect(ROOT_NGINX_CONF).not.toContain('"*"');
  });

  it('root htaccess hides .nginx.conf, .fnx-upload.json and its .part file and lists no folders', () => {
    expect(ROOT_HTACCESS).toContain('Options -Indexes');
    const block = ROOT_HTACCESS.match(/<FilesMatch "\^\\\.\(nginx\\\.conf\|fnx-upload\\\.json\(\\\.part\)\?\)\$">([\s\S]*?)<\/FilesMatch>/)?.[1] ?? '';
    expect(block).toContain('Require all denied');
  });

  it("root htaccess answers the host's own 403 page request with a bare file, before any other rewrite", () => {
    const lines = ROOT_HTACCESS.split('\n').map((line) => line.trim());
    const at = lines.indexOf('RewriteCond %{ENV:REDIRECT_STATUS} ^403$');
    expect(lines[at + 1]).toBe('RewriteRule ^ 403.txt [L]');
    expect(at).toBeGreaterThan(-1);
    expect(at).toBeLessThan(lines.findIndex((line) => line.startsWith('RewriteRule')));
  });

  it('root htaccess sends the bare address to fnx.tools, http to https, and answers a folder with no page as not found', () => {
    expect(ROOT_HTACCESS).toContain('RewriteRule ^$ https://fnx.tools/ [R=302,L]');
    expect(ROOT_HTACCESS).toContain('RewriteCond %{HTTP:CF-Visitor} "scheme\\W+http\\W"');
    expect(ROOT_HTACCESS).toContain('RewriteRule ^ - [R=404,L]');
  });

  it('root nginx file denies .fnx-upload.json and the .part file made while it is saved', () => {
    const match = ROOT_NGINX_CONF.match(/location ~ (\S+) \{([\s\S]*?)\}/);
    const pattern = new RegExp(match?.[1].replace(/^\^\//, '^/') ?? '$^');
    expect(pattern.test('/.fnx-upload.json')).toBe(true);
    expect(pattern.test('/.fnx-upload.json.part')).toBe(true);
    expect(pattern.test('/xfnx-upload.json')).toBe(false);
    expect(match?.[2]).toContain('deny all;');
    expect(match?.[2]).toContain('return 404;');
  });

  it('nginx.conf includes the root file', () => {
    expect(nginxText).toContain('include /usr/share/nginx/html/.nginx.conf;');
  });

  it('root htaccess compresses text and wasm types only', () => {
    expect(ROOT_HTACCESS).toContain('<IfModule mod_deflate.c>');
    for (const t of ['application/wasm', 'text/css', 'text/javascript', 'application/json']) expect(apacheTypes).toContain(t);
    for (const t of notCompressed) expect(apacheTypes).not.toContain(t);
  });

  it('nginx.conf compresses the same types', () => {
    expect(nginxText).toMatch(/^\s*gzip on;/m);
    expect(nginxText).toMatch(/^\s*gzip_vary on;/m);
    expect(nginxText).toMatch(/^\s*gzip_min_length 1024;/m);
    for (const t of ['application/wasm', 'text/css', 'text/javascript', 'application/json']) expect(nginxTypes).toContain(t);
    for (const t of notCompressed) expect(nginxTypes).not.toContain(t);
  });

  it('both servers compress the same types', () => {
    expect(apacheTypes).toEqual(COMPRESSED_TYPES);
    expect([...nginxTypes, 'text/html'].sort()).toEqual([...apacheTypes].sort());
  });
});

describe('security headers for every tool', () => {
  const wanted = {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Strict-Transport-Security': 'max-age=31536000',
  };

  it('lists nosniff, a referrer policy and one-year HSTS for this host only', () => {
    expect(ROOT_HEADERS).toEqual(wanted);
    expect(ROOT_HEADERS['Strict-Transport-Security']).not.toMatch(/includeSubDomains|preload/);
  });

  it('root htaccess sends them inside mod_headers, with no policy and no frame rule', () => {
    const block = ROOT_HTACCESS.match(/<IfModule mod_headers\.c>([\s\S]*?)<\/IfModule>/)?.[1] ?? '';
    for (const [n, v] of Object.entries(wanted)) expect(block).toContain(`Header always set ${n} "${v}"`);
    expect(ROOT_HTACCESS).not.toMatch(/Content-Security-Policy|X-Frame-Options|frame-ancestors/);
  });

  it('root nginx file sends them for the server and again for the tools list', () => {
    for (const [n, v] of Object.entries(wanted)) {
      expect(ROOT_NGINX_CONF.split(`add_header ${n} "${v}" always;`)).toHaveLength(3);
    }
    expect(ROOT_NGINX_CONF).not.toMatch(/Content-Security-Policy|X-Frame-Options/);
  });

  it('every tool block repeats them, because a block with its own add_header drops the outer ones', () => {
    for (const tool of [{ id: 'x' }, { id: 'squoosh', serve: { headers: { 'Cross-Origin-Opener-Policy': 'same-origin' } } }]) {
      for (const [n, v] of Object.entries(wanted)) expect(nginxConf(tool)).toContain(`add_header ${n} "${v}" always;`);
    }
    expect(nginxConf({ id: 'x' })).not.toMatch(/Content-Security-Policy|X-Frame-Options/);
  });

  it('a tool that sets one of them itself is sent that value once', () => {
    const tool = { id: 'x', serve: { headers: { 'Referrer-Policy': 'no-referrer' } } };
    expect(nginxConf(tool).match(/add_header Referrer-Policy/g)).toHaveLength(1);
    expect(nginxConf(tool)).toContain('add_header Referrer-Policy "no-referrer" always;');
  });
});

describe('scan', () => {
  it('finds root paths outside the tool and marks listed outside addresses', () => {
    const dir = temp();
    write(dir, 'index.html', '<script src="/assets/a.js"></script><img src="/x/ok.png"><a href="https://www.google-analytics.com/a">');
    write(dir, 'app.js', 'load("/static/b.wasm"); fetch("https://cdn.jsdelivr.net/npm/x"); get("//api4.ipify.org/?format=json") // see docs.example.com');
    const { rootPaths, hosts } = scan('x', [{ host: 'cdn.jsdelivr.net', why: 'engines' }], dir);
    expect(rootPaths.sort()).toEqual(['app.js: /static/b.wasm', 'index.html: /assets/a.js']);
    expect(hosts.map((h) => [h.host, h.listed])).toEqual([
      ['api4.ipify.org', false],
      ['cdn.jsdelivr.net', true],
      ['www.google-analytics.com', false],
    ]);
  });
});

describe('tool.json rules', () => {
  const base = {
    id: 'x',
    name: { en: 'X', ar: 'X' },
    summary: { en: 'X.', ar: 'X.' },
    category: 'images',
    kind: 'source',
    source: 'https://github.com/a/x',
    license: 'MIT',
    version: 'v1',
    build: { repo: 'https://github.com/a/x', ref: 'v1', commit: 'a'.repeat(40) },
    dates: { added: '2026-10-17', updated: '2026-10-17', checked: '2026-10-17' },
    history: [{ version: 'v1', date: '2026-10-17' }],
  };
  const schemaProblems = (tool) => checkTool('x', tool).filter((p) => !p.includes('README'));

  it('accepts a ready copy (no commands) with serve, outside and deploy', () => {
    const tool = {
      ...base,
      build: { ...base.build, node: '22' },
      deploy: false,
      serve: { spa: true },
      outside: [{ host: 'pixabay.com', why: 'image search, on use' }],
    };
    expect(schemaProblems(tool)).toEqual([]);
  });

  it('refuses paths that climb out of the output folder', () => {
    expect(schemaProblems({ ...base, build: { ...base.build, include: ['../secret'] } }).join()).toMatch(/include/);
    expect(schemaProblems({ ...base, build: { ...base.build, include: ['/etc'] } }).join()).toMatch(/include/);
    expect(schemaProblems({ ...base, build: { ...base.build, include: ['dist/a..b.js'] } })).toEqual([]);
  });

  it('refuses an outside address without a reason', () => {
    expect(schemaProblems({ ...base, outside: [{ host: 'cdn.jsdelivr.net' }] }).join()).toMatch(/why/);
  });
});

describe('ours tools: schema and build', () => {
  const base = {
    id: 'x',
    name: { en: 'X', ar: 'X' },
    summary: { en: 'X.', ar: 'X.' },
    category: 'device-tests',
    kind: 'ours',
    source: 'https://github.com/fnx-tech/fnx-tools',
    license: 'AGPL-3.0-only',
    version: '0.1.0',
    build: { dir: 'app', commands: ['npm ci', 'npm run build'], out: 'dist' },
    dates: { added: '2026-11-09', updated: '2026-11-09', checked: '2026-11-09' },
    history: [{ version: '0.1.0', date: '2026-11-09' }],
  };
  const schemaProblems = (tool) => checkTool('x', tool).filter((p) => !p.includes('README'));

  it('accepts an ours tool with build.dir', () => {
    expect(schemaProblems(base)).toEqual([]);
  });

  it('refuses an ours tool without build', () => {
    const { build, ...tool } = base;
    expect(schemaProblems(tool).join()).toMatch(/build/);
  });

  it('refuses an ours tool with an upstream commit', () => {
    expect(schemaProblems({ ...base, build: { ...base.build, commit: 'a'.repeat(40) } }).join()).toMatch(/commit/);
  });

  it('runs the commands in tools/<id>/<dir> and publishes out to dist/<id>', () => {
    const tools = temp();
    const dist = temp();
    mkdirSync(join(tools, 'x', 'app'), { recursive: true });
    const cmd = `node -e "require('fs').mkdirSync('out',{recursive:true});require('fs').writeFileSync('out/index.html','ok')"`;
    buildOurs({ ...base, build: { dir: 'app', commands: [cmd], out: 'out' } }, tools, dist);
    expect(readFileSync(join(dist, 'x', 'index.html'), 'utf8')).toBe('ok');
  });

  it('refuses an ours tool without build.out', () => {
    const { out, ...build } = base.build;
    expect(schemaProblems({ ...base, build }).join()).toMatch(/\/build must have required property 'out'/);
  });

  it('refuses a source tool with build.dir', () => {
    const build = { repo: 'https://github.com/a/b', ref: 'main', commit: 'a'.repeat(40), out: 'dist' };
    const source = { ...base, kind: 'source', build };
    expect(schemaProblems(source)).toEqual([]);
    expect(schemaProblems({ ...source, build: { ...build, dir: 'app' } }).join()).toMatch(/dir/);
  });

  it('refuses a hosted tool with build.dir', () => {
    const release = { url: 'https://example.com/x.zip', sha256: 'a'.repeat(64), entry: 'index.html' };
    const hosted = { ...base, kind: 'hosted', release, build: { include: ['index.html'] } };
    expect(schemaProblems(hosted)).toEqual([]);
    expect(schemaProblems({ ...hosted, build: { ...hosted.build, dir: 'app' } }).join()).toMatch(/\/build\/dir/);
  });

  it('refuses an ours tool with a release', () => {
    const release = { url: 'https://example.com/x.zip', sha256: 'a'.repeat(64), entry: 'index.html' };
    expect(schemaProblems({ ...base, release }).join()).toMatch(/\/release/);
  });

  it('refuses a build.dir with a backslash or a drive letter', () => {
    for (const dir of ['..\\x', 'app\\..\\..', 'C:\\x', 'c:x']) {
      expect(schemaProblems({ ...base, build: { ...base.build, dir } }).join(), dir).toMatch(/\/build\/dir/);
    }
  });

  it('stops with the folder name when tools/<id>/<dir> is missing', () => {
    expect(() => buildOurs(base, temp(), temp())).toThrow(/tools\/x\/app does not exist/);
  });
});
