// The folder of the api target: no dev files, and a config.php that php reads back exactly.
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { BUILD_MARK, buildServer, configValues, isDevFile, mailValues, removeToolBuild, usageLists } from '../../scripts/lib/server-build.mjs';

const temps = [];
const tmp = () => {
  const d = mkdtempSync(join(tmpdir(), 'fnx-sb-'));
  temps.push(d);
  return d;
};
afterEach(() => {
  for (const d of temps.splice(0)) rmSync(d, { recursive: true, force: true });
});

const SAMPLE = `<?php
return [
    'origin' => 'https://fnx.tools',
    'secret' => 'CHANGE-ME',
    'data_dir' => '/home/USER/fnx-data',
    'db' => ['dsn' => 'mysql:host=CHANGE', 'user' => 'CHANGE', 'pass' => 'CHANGE'],
    'prices' => ['outlier_percent' => 3.0, 'quota' => 25 * 1024 * 1024],
    'usage' => ['allowed_tools' => [], 'allowed_widgets' => [], 'max_tools' => 50],
    'mail' => ['resend_api_key' => null],
    'admin' => ['email' => 'CHANGE@example.com', 'mail_from' => 'noreply@fnx.tools'],
    'backup' => ['key' => 'CHANGE-ME', 'mail_from' => 'noreply@fnx.tools'],
    'matomo' => ['url' => 'https://CHANGE.example.com/', 'site_id' => 5],
];
`;

function serverFolder() {
  const dir = tmp();
  const files = {
    'config.sample.php': SAMPLE,
    'README.md': 'x',
    'schema.sql': 'x',
    '.htaccess': 'Options -Indexes\n',
    '.gitignore': 'x',
    'lib/app.php': '<?php',
    'lib/notes.md': 'x',
    'tests/run.php': '<?php',
    'tests/fixtures/a.json': '{}',
    'usage/index.php': '<?php',
    'usage/usageTest.php': '<?php',
    'announcements/index.php': '<?php',
    'announcements/announcements.sample.json': '{}',
  };
  for (const [rel, text] of Object.entries(files)) {
    mkdirSync(join(dir, ...rel.split('/').slice(0, -1)), { recursive: true });
    writeFileSync(join(dir, ...rel.split('/')), text);
  }
  return dir;
}

const NASTY = `p"a'ss\\w\\\\ord$x{$y}\`\${z}<?php ?>é`;
const env = (extra = {}) =>
  Object.entries({
    DB_HOST: 'db.example.org',
    DB_NAME: 'fnx',
    DB_USER: "us'er",
    DB_PASS: NASTY,
    ADMIN_EMAIL: 'owner@example.org',
    DATA_DIR: '',
    SECRET: 's'.repeat(64),
    BACKUP_KEY: Buffer.alloc(32, 7).toString('base64'),
    ...extra,
  })
    .map(([k, v]) => `${k}=${v}`)
    .join('\n');

function envFile(extra) {
  const file = join(tmp(), '.server.env');
  writeFileSync(file, env(extra));
  return file;
}
const lists = { tools: ['a-tool', 'b-tool'], widgets: ['clock', 'weather'] };
const readBack = (file) => JSON.parse(spawnSync('php', ['-r', 'echo json_encode(require $argv[1]);', file], { encoding: 'utf8' }).stdout);
const walk = (dir, base = dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(join(dir, e.name), base) : [join(dir, e.name).slice(base.length + 1)]));

describe('buildServer', () => {
  it('holds no test, sample, README, schema or dotfile other than .htaccess', () => {
    const out = join(tmp(), 'out');
    buildServer({ out, serverDir: serverFolder(), envFile: envFile(), dataDir: '/home/u/fnx-data', lists });
    expect(walk(out).sort()).toEqual(['.fnx-server-build', '.htaccess', 'announcements/index.php', 'config.php', 'lib/app.php', 'usage/index.php']);
  });

  it('writes config.php with mode 600 and the folder with no access for others', () => {
    const out = join(tmp(), 'out');
    buildServer({ out, serverDir: serverFolder(), envFile: envFile(), dataDir: '/home/u/fnx-data', lists });
    expect(statSync(join(out, 'config.php')).mode & 0o777).toBe(0o600);
    expect(statSync(out).mode & 0o077).toBe(0);
  });

  it('php reads every value back exactly, whatever quotes, backslashes and dollar signs it holds', () => {
    const out = join(tmp(), 'out');
    buildServer({ out, serverDir: serverFolder(), envFile: envFile(), dataDir: '/home/u/fnx-data', lists });
    const config = readBack(join(out, 'config.php'));
    expect(config.db).toEqual({ dsn: 'mysql:host=db.example.org;dbname=fnx;charset=utf8mb4', user: "us'er", pass: NASTY });
    expect(config.secret).toBe('s'.repeat(64));
    expect(config.admin).toEqual({ email: 'owner@example.org', mail_from: 'noreply@fnx.tools' });
    expect(config.data_dir).toBe('/home/u/fnx-data');
    expect(config.usage).toEqual({ allowed_tools: ['a-tool', 'b-tool'], allowed_widgets: ['clock', 'weather'], max_tools: 50 });
    expect(config.matomo).toEqual({ url: 'https://stats.fnx.tools/matomo.php', site_id: 1 });
    expect(config.prices.quota).toBe(25 * 1024 * 1024);
  });

  it('without the mail fields no key is set and the senders stay as in the sample', () => {
    const out = join(tmp(), 'out');
    buildServer({ out, serverDir: serverFolder(), envFile: envFile(), dataDir: '/d', lists });
    const config = readBack(join(out, 'config.php'));
    expect(config.mail).toEqual({ resend_api_key: null });
    expect(config.backup.mail_from).toBe('noreply@fnx.tools');
  });

  it('an empty RESEND_API_KEY gives one warning line; a key gives none', () => {
    const lines = [];
    buildServer({ out: join(tmp(), 'out'), serverDir: serverFolder(), envFile: envFile(), dataDir: '/d', lists, warn: (line) => lines.push(line) });
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/RESEND_API_KEY is empty.*mail\(\).*refuses/);
    const keyed = [];
    buildServer({
      out: join(tmp(), 'out'),
      serverDir: serverFolder(),
      envFile: envFile({ RESEND_API_KEY: 're_abc_123' }),
      dataDir: '/d',
      lists,
      warn: (line) => keyed.push(line),
    });
    expect(keyed).toEqual([]);
  });

  it('RESEND_API_KEY fills the key and MAIL_FROM_ADDRESS both senders', () => {
    const out = join(tmp(), 'out');
    const mail = { RESEND_API_KEY: 're_abc_123', MAIL_FROM_ADDRESS: 'box@example.org' };
    buildServer({ out, serverDir: serverFolder(), envFile: envFile(mail), dataDir: '/d', lists });
    const config = readBack(join(out, 'config.php'));
    expect(config.mail).toEqual({ resend_api_key: 're_abc_123' });
    expect([config.admin.mail_from, config.backup.mail_from]).toEqual(['box@example.org', 'box@example.org']);
  });

  it('a wrong key or sender stops the build and names the field, never its value', () => {
    expect(mailValues({ RESEND_API_KEY: 'pasted-something-else', MAIL_FROM_ADDRESS: 'nobody' }).problems).toEqual([
      'RESEND_API_KEY is not a Resend key (it starts with re_).',
      'MAIL_FROM_ADDRESS is not a mail address.',
    ]);
  });

  it('pads an unpadded backup key so php decodes it strictly', () => {
    const out = join(tmp(), 'out');
    const key = Buffer.alloc(32, 9).toString('base64').replace(/=+$/, '');
    buildServer({ out, serverDir: serverFolder(), envFile: envFile({ BACKUP_KEY: key }), dataDir: '/d', lists });
    const config = readBack(join(out, 'config.php'));
    expect(Buffer.from(config.backup.key, 'base64')).toHaveLength(32);
    expect(config.backup.key.length % 4).toBe(0);
  });

  it('a missing field stops with its name and none of the values', () => {
    const err = (extra) => {
      try {
        buildServer({ out: join(tmp(), 'out'), serverDir: serverFolder(), envFile: envFile(extra), dataDir: '/d', lists });
      } catch (e) {
        return e.message;
      }
      return '';
    };
    const message = err({ DB_PASS: '', ADMIN_EMAIL: '' });
    expect(message).toContain('DB_PASS');
    expect(message).toContain('ADMIN_EMAIL');
    expect(message).not.toContain('db.example.org');
    expect(message).not.toContain('s'.repeat(64));
    expect(err({ SECRET: 'short-secret-value' })).toContain('SECRET');
    expect(err({ SECRET: 'short-secret-value' })).not.toContain('short-secret-value');
  });

  it('an empty DATA_DIR stops the build and names --data-dir; the flag fills it', () => {
    const options = { out: join(tmp(), 'out'), serverDir: serverFolder(), envFile: envFile(), lists };
    expect(() => buildServer(options)).toThrow(/DATA_DIR.*--data-dir/);
    expect(() => buildServer({ ...options, dataDir: 'relative' })).toThrow(/absolute/);
    expect(() => buildServer({ ...options, dataDir: '/ok/folder' })).not.toThrow();
  });

  it('a placeholder the sample keeps stops the build and names the key', () => {
    const dir = serverFolder();
    writeFileSync(join(dir, 'config.sample.php'), SAMPLE.replace("'origin' => 'https://fnx.tools'", "'origin' => 'CHANGE-origin'"));
    expect(() => buildServer({ out: join(tmp(), 'out'), serverDir: dir, envFile: envFile(), dataDir: '/d', lists })).toThrow('origin');
  });

  it('leaves an earlier build out of the new one', () => {
    const out = join(tmp(), 'out');
    const options = { out, serverDir: serverFolder(), envFile: envFile(), dataDir: '/d', lists };
    buildServer(options);
    writeFileSync(join(out, 'stale.php'), 'x');
    buildServer(options);
    expect(walk(out)).not.toContain('stale.php');
  });

  it('refuses an --out folder that holds something and was not made by the tool', () => {
    const out = join(tmp(), 'out');
    mkdirSync(out);
    writeFileSync(join(out, 'mine.txt'), 'keep');
    const options = { out, serverDir: serverFolder(), envFile: envFile(), dataDir: '/d', lists };
    expect(() => buildServer(options)).toThrow(/not empty and was not made by this tool/);
    expect(walk(out)).toEqual(['mine.txt']);
    const file = join(tmp(), 'file');
    writeFileSync(file, 'x');
    expect(() => buildServer({ ...options, out: file })).toThrow(/is a file/);
  });

  it('accepts an empty folder and a new one', () => {
    const empty = join(tmp(), 'empty');
    mkdirSync(empty);
    const options = { serverDir: serverFolder(), envFile: envFile(), dataDir: '/d', lists };
    expect(() => buildServer({ ...options, out: empty })).not.toThrow();
    expect(() => buildServer({ ...options, out: join(tmp(), 'new') })).not.toThrow();
  });

  it('deletes only a folder it built', () => {
    const out = join(tmp(), 'out');
    buildServer({ out, serverDir: serverFolder(), envFile: envFile(), dataDir: '/d', lists });
    expect(removeToolBuild(out)).toBe(true);
    expect(walk(tmp()).length).toBe(0);
    const other = tmp();
    writeFileSync(join(other, 'x.txt'), 'x');
    expect(removeToolBuild(other)).toBe(false);
    expect(walk(other)).toEqual(['x.txt']);
    expect(BUILD_MARK).toBe('.fnx-server-build');
  });
});

describe('details', () => {
  it('isDevFile', () => {
    expect(isDevFile('tests', true)).toBe(true);
    expect(isDevFile('.htaccess', false)).toBe(false);
    expect(isDevFile('config.sample.php', false)).toBe(true);
    expect(isDevFile('index.php', false)).toBe(false);
  });

  it('configValues reports a bad database address by field name', () => {
    const { problems } = configValues(
      { DB_HOST: 'a;b', DB_NAME: 'x', DB_USER: 'u', DB_PASS: 'p', ADMIN_EMAIL: 'a@b', SECRET: 's'.repeat(40), BACKUP_KEY: Buffer.alloc(32).toString('base64') },
      { dataDir: '/d' },
    );
    expect(problems).toEqual(['DB_HOST has a character not allowed in a database address.']);
  });

  it('usageLists takes ids from the tool list and the card folders', () => {
    const cards = tmp();
    for (const [folder, id] of [
      ['clock', 'clock'],
      ['store-widget', 'store-widget'],
    ]) {
      mkdirSync(join(cards, folder));
      writeFileSync(join(cards, folder, 'card.tsx'), `export const card = defineCard({\n  id: '${id}',\n  other: 'x',\n});\n`);
    }
    mkdirSync(join(cards, 'no-card'));
    const got = usageLists({ toolsList: [{ tool: { id: 'b' } }, { tool: { id: 'a' } }, { tool: null }], cardsDir: cards });
    expect(got).toEqual({ tools: ['a', 'b'], widgets: ['clock', 'store-widget'] });
  });

  it('the real tool list and card folders give non-empty lists', () => {
    const got = usageLists();
    expect(got.tools.length).toBeGreaterThan(0);
    expect(got.widgets).toContain('clock');
  });
});
