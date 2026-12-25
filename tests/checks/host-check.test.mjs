// The one-time host check: sent, called once, removed, also when a step fails; no secret in what it prints.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { oneTimeFile, requestBody, runHostCheck, schemaStatements, TOKEN_HEADER } from '../../scripts/lib/host-check.mjs';
import { SERVER_DIR } from '../../scripts/lib/server-build.mjs';

const temps = [];
afterEach(() => {
  for (const d of temps.splice(0)) rmSync(d, { recursive: true, force: true });
});

function fakeFtps({ failDelete = false, failSend = false } = {}) {
  const host = {
    files: new Map(),
    dirs: new Set(),
    ops: {
      sendFile: async (rel, from) => {
        if (failSend) throw new Error('send broke');
        host.files.set(rel, readFileSync(from, 'utf8'));
        host.dirs.add(rel.split('/')[0]);
      },
      deleteFile: async (rel) => {
        if (failDelete) throw new Error('delete refused');
        host.files.delete(rel);
      },
      removeDir: async (d) => {
        if (failDelete) throw new Error('remove refused');
        host.dirs.delete(d);
      },
    },
  };
  return host;
}

const body = { db: { dsn: 'mysql:host=h;dbname=n;charset=utf8mb4', user: 'dbuser-secret', pass: 'dbpass-secret' } };
const quiet = { log: () => {} };
const answer = (data) => async () => ({ ok: true, status: 200, text: async () => JSON.stringify(data) });

describe('runHostCheck', () => {
  it('sends one file under a long random folder, calls it once with a 64-character token, and removes it', async () => {
    const host = fakeFtps();
    const calls = [];
    const fetcher = async (url, init) => {
      calls.push({ url, init, sentNow: [...host.files.keys()] });
      return answer({ php: '8.3.1', extensions: ['curl'], database: { tested: true, ok: true, version: '8' } })();
    };
    await runHostCheck('facts', { ftps: host.ops, body, fetcher, baseUrl: 'https://x.test/api/', expectedHost: 'x.test', ...quiet });
    expect(calls).toHaveLength(1);
    expect(calls[0].sentNow).toHaveLength(1);
    expect(calls[0].sentNow[0]).toMatch(/^hc-[0-9a-f]{32}\/index\.php$/);
    expect(calls[0].url).toBe(`https://x.test/api/${calls[0].sentNow[0]}`);
    const token = calls[0].init.headers[TOKEN_HEADER];
    expect(token).toMatch(/^[0-9a-f]{64}$/);
    expect(host.files.size).toBe(0);
    expect(host.dirs.size).toBe(0);
  });

  it('the file on the host holds the token only as a hash, and no login', async () => {
    const host = fakeFtps();
    let text = '';
    let token = '';
    const fetcher = async (_u, init) => {
      text = [...host.files.values()][0];
      token = init.headers[TOKEN_HEADER];
      return answer({})();
    };
    await runHostCheck('facts', { ftps: host.ops, body, fetcher, ...quiet });
    expect(text).not.toContain(token);
    expect(text).not.toContain('dbpass-secret');
    expect(text).toContain('hash_equals');
  });

  it('a failed call still removes the file, and the message holds no secret', async () => {
    const host = fakeFtps();
    const fetcher = async () => {
      throw new Error('boom dbpass-secret');
    };
    await expect(runHostCheck('facts', { ftps: host.ops, body, fetcher, secrets: ['dbpass-secret'], ...quiet })).rejects.toThrow(/boom \[hidden\]/);
    expect(host.files.size).toBe(0);
    expect(host.dirs.size).toBe(0);
  });

  it('a wrong answer status or text still removes the file', async () => {
    for (const fetcher of [
      async () => ({ ok: false, status: 500, text: async () => '' }),
      async () => ({ ok: true, status: 200, text: async () => 'not json' }),
    ]) {
      const host = fakeFtps();
      await expect(runHostCheck('facts', { ftps: host.ops, body, fetcher, ...quiet })).rejects.toThrow();
      expect(host.files.size).toBe(0);
    }
  });

  it('a failed send still tries to remove, and nothing is called', async () => {
    const host = fakeFtps({ failSend: true });
    let called = false;
    await expect(runHostCheck('facts', { ftps: host.ops, body, fetcher: async () => (called = true), ...quiet })).rejects.toThrow('send broke');
    expect(called).toBe(false);
  });

  it('says loudly when the removal fails', async () => {
    const host = fakeFtps({ failDelete: true });
    const error = await runHostCheck('facts', { ftps: host.ops, body, fetcher: answer({}), ...quiet }).catch((e) => e);
    expect(error.removalFailed).toBe(true);
    expect(error.message).toMatch(/^!!! THE ONE-TIME FILE MAY STILL BE ON THE HOST: delete the folder hc-[0-9a-f]{32} in api\/ by hand now\./);
  });

  it('prints nothing that holds a secret, even if the host answers with one', async () => {
    const lines = [];
    const host = fakeFtps();
    const data = { php: '8.3', database: { tested: true, ok: false, error: 'PDOException dbpass-secret' }, access_logs: [] };
    await runHostCheck('facts', { ftps: host.ops, body, fetcher: answer(data), secrets: ['dbpass-secret', 'dbuser-secret'], log: (l) => lines.push(l) });
    expect(lines.join('\n')).not.toContain('dbpass-secret');
    expect(lines.join('\n')).toContain('NOT reachable');
  });

  it('refuses an action it does not know', () => {
    expect(() => oneTimeFile('shell', 'tok')).toThrow(/Unknown action/);
  });
});

describe('requestBody', () => {
  const vars = { DB_HOST: 'h', DB_NAME: 'n', DB_USER: 'u', DB_PASS: 'p', STATS_DB_NAME: 's', STATS_DB_USER: 'su', STATS_DB_PASS: 'sp' };
  it('names missing fields only', () => {
    expect(() => requestBody('facts', { ...vars, DB_PASS: '', STATS_DB_NAME: '' })).toThrow(
      'DB_PASS, STATS_DB_NAME are missing or empty in fnx-home/.server.env.',
    );
  });
  it('schema needs only the main login', () => {
    expect(requestBody('schema', { DB_HOST: 'h', DB_NAME: 'n', DB_USER: 'u', DB_PASS: 'p' })).toEqual({
      db: { dsn: 'mysql:host=h;dbname=n;charset=utf8mb4', user: 'u', pass: 'p' },
    });
  });
  it('facts adds the statistics login and the data folder only when given', () => {
    expect(requestBody('facts', vars).data_dir).toBeUndefined();
    expect(requestBody('facts', vars, '/home/x/data').data_dir).toBe('/home/x/data');
    expect(requestBody('facts', vars).stats.user).toBe('su');
  });
});

describe('schemaStatements', () => {
  it('reads every statement of the real schema.sql, each safe to run twice', () => {
    const list = schemaStatements(readFileSync(new URL('../../../fnx-home/server/schema.sql', import.meta.url), 'utf8'));
    expect(list.length).toBeGreaterThan(5);
    expect(list.every((s) => /^CREATE TABLE IF NOT EXISTS/i.test(s.sql))).toBe(true);
  });
  it('stops on a statement that fails the second time', () => {
    expect(() => schemaStatements('CREATE TABLE a (x INT);')).toThrow(/cannot be run twice/);
    expect(() => schemaStatements('CREATE TABLE IF NOT EXISTS a (x INT);\nDROP TABLE a;')).toThrow(/Statement 2/);
  });
});

describe('mail and lock', () => {
  it('mail goes only to the admin address, which is never printed', async () => {
    expect(() => requestBody('mail', {})).toThrow('ADMIN_EMAIL is missing or empty');
    const body = requestBody('mail', { ADMIN_EMAIL: 'owner@example.test' });
    expect(body).toEqual({ to: 'owner@example.test', from: 'noreply@fnx.tools' });
    const lines = [];
    const data = {
      sendmail_path: '/x',
      tries: [
        { sender: 'ours', sent: false, error: 'refused for owner@example.test' },
        { sender: 'host', sent: true },
      ],
    };
    await runHostCheck('mail', { ftps: fakeFtps().ops, body, fetcher: answer(data), secrets: [body.to], log: (l) => lines.push(l) });
    expect(lines).toEqual([
      'sendmail_path /x',
      'Sender "ours": REFUSED (refused for [hidden])',
      'Sender "host": accepted',
      'Resend: not set up (RESEND_API_KEY is empty in .server.env)',
    ]);
  });

  it('mail also tries Resend when its key is filled, and prints the step but not the key', async () => {
    const body = requestBody('mail', { ADMIN_EMAIL: 'owner@example.test', RESEND_API_KEY: 're_secret_value', MAIL_FROM_ADDRESS: 'box@example.org' });
    expect(body).toEqual({ to: 'owner@example.test', from: 'box@example.org', resend: { key: 're_secret_value' } });
    expect(() => requestBody('mail', { ADMIN_EMAIL: 'a@b.c', RESEND_API_KEY: 'x' })).toThrow('RESEND_API_KEY is not a Resend key');
    const lines = [];
    const log = (l) => lines.push(l);
    const refused = { sendmail_path: '', tries: [], resend: { tried: true, sent: false, step: 'status-401 re_secret_value' } };
    await runHostCheck('mail', { ftps: fakeFtps().ops, body, fetcher: answer(refused), secrets: [body.resend.key], log });
    expect(lines).toContain('Resend: REFUSED at step "status-401 [hidden]"');
    await runHostCheck('mail', { ftps: fakeFtps().ops, body, fetcher: answer({ ...refused, resend: { tried: true, sent: true, step: '' } }), log });
    expect(lines).toContain('Resend: accepted');
  });

  it('the generated mail file is valid php and loads the server own mailer', () => {
    const dir = mkdtempSync(join(tmpdir(), 'fnx-hc-'));
    temps.push(dir);
    const file = join(dir, 'index.php');
    writeFileSync(file, oneTimeFile('mail', 't'));
    expect(readFileSync(file, 'utf8')).toContain("'/lib/mail.php'");
    const lint = spawnSync('php', ['-l', file], { encoding: 'utf8' });
    expect(lint.status).toBe(0);
  });

  // mail() hands the message to sendmail_path, here a file, and lib/mail.php is a stand-in that notes what Resend would get: nothing is sent.
  const runMail = (withTemplate) => {
    const api = mkdtempSync(join(tmpdir(), 'fnx-hc-'));
    temps.push(api);
    mkdirSync(join(api, 'lib'));
    mkdirSync(join(api, 'hc-1'));
    if (withTemplate) copyFileSync(join(SERVER_DIR, 'lib', 'mailtemplate.php'), join(api, 'lib', 'mailtemplate.php'));
    writeFileSync(
      join(api, 'lib', 'mail.php'),
      `<?php final class ResendMailer { public function __construct(string $k, string $f) {} public function failedStep(): ?string { return null; }
      public function send(string $to, string $subject, string $text, ?string $html = null): bool { file_put_contents(dirname(__DIR__) . '/resend.json', json_encode([$subject, $text, $html])); return true; } }`,
    );
    // The CLI has no request body, so the test feeds the request on stdin.
    writeFileSync(join(api, 'hc-1', 'index.php'), oneTimeFile('mail', 't').replace("'php://input'", "'php://stdin'"));
    const code = `$_SERVER['REQUEST_METHOD']='POST'; $_SERVER['HTTP_X_FNX_CHECK']='t'; include $argv[1];`;
    const input = JSON.stringify({ to: 'owner@example.test', from: 'noreply@fnx.tools', resend: { key: 're_x' } });
    const out = spawnSync('php', ['-d', `sendmail_path=cat > ${join(api, 'sent.eml')}`, '-r', code, join(api, 'hc-1', 'index.php')], {
      encoding: 'utf8',
      input,
    });
    const [subject, text, html] = JSON.parse(readFileSync(join(api, 'resend.json'), 'utf8'));
    return { data: JSON.parse(out.stdout), sent: existsSync(join(api, 'sent.eml')) ? readFileSync(join(api, 'sent.eml'), 'utf8') : '', subject, text, html };
  };

  it('the mail check uses the server template on the host: its words by mail(), its words and html by Resend', () => {
    const got = runMail(true);
    expect(got.data.tries).toEqual([{ sender: 'ours', sent: true, error: '' }]);
    expect(got.data.resend).toEqual({ tried: true, sent: true, step: '' });
    expect(got.sent).toContain('Subject: fnx.tools mail check');
    expect(got.sent).toContain('This is a test of the mail the fnx.tools server sends. Nothing to do.');
    expect(got.subject).toBe('fnx.tools mail check');
    expect(got.text).toBe('This is a test of the mail the fnx.tools server sends. Nothing to do.\n');
    expect(got.html).toContain('>Mail check</p>');
    const addresses = [...got.html.matchAll(/(?:href|src)="([^"]*)"|https?:\/\/[^\s"'<>)]+/g)].map((m) => m[1] ?? m[0]);
    expect([...new Set(addresses)]).toEqual(['https://fnx.tools']);
  });

  it('the mail check sends its own plain words when the host has no template yet', () => {
    const got = runMail(false);
    expect(got.subject).toBe('fnx.tools mail check');
    expect(got.text).toBe('This is a test of the mail the fnx.tools server sends. Nothing to do.\n');
    expect(got.html).toBeNull();
    expect(got.sent).toContain('Subject: fnx.tools mail check');
  });

  it('lock sets config.php to 600 beside the one-time folder and keeps it readable', () => {
    const api = mkdtempSync(join(tmpdir(), 'fnx-hc-'));
    temps.push(api);
    mkdirSync(join(api, 'hc-1'));
    writeFileSync(join(api, 'config.php'), '<?php return [];', { mode: 0o644 });
    writeFileSync(join(api, 'hc-1', 'index.php'), oneTimeFile('lock', 't'));
    const code = `$_SERVER['REQUEST_METHOD']='POST'; $_SERVER['HTTP_X_FNX_CHECK']='t'; include $argv[1];`;
    const out = spawnSync('php', ['-r', code, join(api, 'hc-1', 'index.php')], { encoding: 'utf8' });
    expect(JSON.parse(out.stdout)).toEqual({ found: true, owned: true, changed: true, mode: '600', readable: true });
    expect(statSync(join(api, 'config.php')).mode & 0o777).toBe(0o600);
  });
});

describe('the generated php', () => {
  const run = (file, token, method = 'POST') => {
    const dir = mkdtempSync(join(tmpdir(), 'fnx-hc-'));
    temps.push(dir);
    const path = join(dir, 'index.php');
    writeFileSync(path, file);
    const code = `$_SERVER['REQUEST_METHOD']='${method}'; $_SERVER['HTTP_X_FNX_CHECK']=${JSON.stringify(token)}; include $argv[1];`;
    return spawnSync('php', ['-r', code, path], { encoding: 'utf8' });
  };

  it('answers the facts with the right token and nothing with a wrong one', () => {
    const file = oneTimeFile('facts', 'right-token');
    const good = run(file, 'right-token');
    const data = JSON.parse(good.stdout);
    expect(data.php).toMatch(/^8\./);
    expect(Array.isArray(data.extensions)).toBe(true);
    expect(data.database).toEqual({ tested: false });
    expect(run(file, 'wrong-token').stdout).toBe('');
    expect(run(file, 'right-token', 'GET').stdout).toBe('');
  });

  it('removes itself after answering', () => {
    const dir = mkdtempSync(join(tmpdir(), 'fnx-hc-'));
    temps.push(dir);
    const path = join(dir, 'index.php');
    writeFileSync(path, oneTimeFile('schema', 't', { statements: [{ table: 'a', sql: 'CREATE TABLE IF NOT EXISTS a (x INT)' }] }));
    spawnSync('php', ['-r', `$_SERVER['REQUEST_METHOD']='POST'; $_SERVER['HTTP_X_FNX_CHECK']='t'; include $argv[1];`, path], { encoding: 'utf8' });
    expect(() => readFileSync(path)).toThrow();
  });
});

describe('the call to the host', () => {
  it('follows no redirect and is sent only over https to the expected host', async () => {
    const host = fakeFtps();
    const seen = [];
    const fetcher = async (url, init) => {
      seen.push({ url, redirect: init.redirect });
      return answer({ php: '8' })();
    };
    await runHostCheck('facts', { ftps: host.ops, body, fetcher, ...quiet });
    expect(seen[0].redirect).toBe('error');
    expect(seen[0].url.startsWith('https://fnx.tools/api/')).toBe(true);
  });

  it('refuses another host or plain http, removes the file, and sends nothing', async () => {
    for (const baseUrl of ['https://evil.test/api/', 'http://fnx.tools/api/']) {
      const host = fakeFtps();
      let called = false;
      const fetcher = async () => {
        called = true;
        return answer({})();
      };
      await expect(runHostCheck('facts', { ftps: host.ops, body, fetcher, baseUrl, ...quiet })).rejects.toThrow(/only over https on the expected host/);
      expect(called).toBe(false);
      expect(host.files.size).toBe(0);
    }
  });
});
