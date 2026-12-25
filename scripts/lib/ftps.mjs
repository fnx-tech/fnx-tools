// The only code that talks to a host: FTPS through curl, with the login given to curl on standard input.
import { spawn } from 'node:child_process';
import { basename, dirname } from 'node:path/posix';

export const RETRY_WAITS = [2000, 4000, 8000];
const NOT_FOUND = 78;
const NO_SUCH_FOLDER = 9;
const LOGIN_REFUSED = 67;
const QUOTE_FAILED = 21;

// curl config strings: backslash escapes; a line break would start a new option.
function q(text) {
  // biome-ignore lint/suspicious/noControlCharactersInRegex: line breaks and the like are refused
  if (/[\u0000-\u001f]/.test(text)) throw new Error('A value sent to curl has a control character.');
  return `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

const encodePath = (p) => p.split('/').map(encodeURIComponent).join('/');
const sleepMs = (ms) => new Promise((r) => setTimeout(r, ms));

/**
 * Named operations on one site folder; paths are relative to it.
 * options.curl: the curl program; options.sleep: waits between retries (tests replace both).
 */
export function createFtps(settings, options = {}) {
  const { curl = 'curl', sleep = sleepMs } = options;
  const { host, port, mode, user, pass, dir, parentDir } = settings;
  const base = dir.replace(/^\/+|\/+$/g, '');
  const scheme = mode === 'implicit' ? 'ftps' : 'ftp';

  const clean = (text) => {
    let out = String(text);
    for (const secret of [pass, encodeURIComponent(pass), user, encodeURIComponent(user)]) if (secret) out = out.split(secret).join('[hidden]');
    return out;
  };

  const urlFor = (rel, isDir = false) => {
    const path = [base && encodePath(base), rel && encodePath(rel)].filter(Boolean).join('/');
    return `${scheme}://${host}:${port}/${path}${isDir && path ? '/' : ''}`;
  };

  function run(url, extra = []) {
    const config = [
      'silent',
      'show-error',
      'connect-timeout = 30',
      'max-time = 900',
      `user = ${q(`${user}:${pass}`)}`,
      `url = ${q(url)}`,
      ...(mode === 'implicit' ? [] : ['ssl-reqd']),
      ...extra,
    ].join('\n');
    return new Promise((resolve, reject) => {
      const child = spawn(curl, ['--config', '-'], { stdio: ['pipe', 'pipe', 'pipe'] });
      const out = [];
      let err = '';
      child.stdout.on('data', (d) => out.push(d));
      child.stderr.on('data', (d) => {
        err += d;
      });
      child.on('error', (e) => reject(new Error(`Could not start curl: ${clean(e.message)}`)));
      child.on('close', (code) => resolve({ code, out: Buffer.concat(out), err: clean(err).trim() }));
      child.stdin.on('error', () => {});
      child.stdin.end(config);
    });
  }

  async function ok(label, url, extra, allow = []) {
    const res = await run(url, extra);
    if (res.code === 0 || allow.includes(res.code)) return res;
    const err = new Error(res.code === LOGIN_REFUSED ? `${label}: the host refused the login.` : `${label}: curl failed (exit ${res.code}) ${res.err}`);
    err.curlCode = res.code;
    throw err;
  }

  async function withRetry(fn) {
    for (let attempt = 0; ; attempt++) {
      try {
        return await fn();
      } catch (e) {
        if (e.curlCode === LOGIN_REFUSED || attempt >= RETRY_WAITS.length) throw e;
        await sleep(RETRY_WAITS[attempt]);
      }
    }
  }

  return {
    /**
     * The file's bytes, or null when the host has no such file. A subfolder that does not exist yet has no files either;
     * that counts only when the login's own folder (`parentDir`) opens, so a wrong folder in the settings is still an error.
     */
    readFile: (rel) =>
      withRetry(async () => {
        const res = await ok(`read ${rel}`, urlFor(rel), [], parentDir === undefined ? [NOT_FOUND] : [NOT_FOUND, NO_SUCH_FOLDER]);
        if (res.code === NO_SUCH_FOLDER) {
          await ok(`open the folder above ${rel}`, `${scheme}://${host}:${port}/${parentDir ? `${encodePath(parentDir)}/` : ''}`, ['head']);
          return null;
        }
        return res.code === NOT_FOUND ? null : res.out;
      }),
    /** Sends under <name>.part, then renames, so a half-sent file never serves. A failed send tries once to delete the .part and says so when it cannot. */
    sendFile: async (rel, localPath) => {
      const name = basename(rel);
      try {
        return await withRetry(() =>
          ok(`send ${rel}`, urlFor(`${rel}.part`), [
            `upload-file = ${q(localPath)}`,
            'ftp-create-dirs',
            `quote = ${q(`-RNFR ${name}.part`)}`,
            `quote = ${q(`-RNTO ${name}`)}`,
          ]),
        );
      } catch (e) {
        const gone = await run(urlFor(dirname(rel) === '.' ? '' : dirname(rel), true), ['head', `quote = ${q(`-DELE ${name}.part`)}`]).then(
          (res) => res.code === 0 || res.code === QUOTE_FAILED,
          () => false,
        );
        if (!gone) e.message += ` The unfinished file ${rel}.part may be on the host: delete it by hand.`;
        throw e;
      }
    },
    /** Sets the file's mode with SITE CHMOD. True when the host did it; false when it refused or the call failed (the file keeps the host's default mode). */
    setMode: async (rel, mode) => {
      if (!/^[0-7]{3,4}$/.test(mode)) throw new Error('A file mode is three or four octal digits.');
      const res = await run(urlFor(dirname(rel) === '.' ? '' : dirname(rel), true), ['head', `quote = ${q(`SITE CHMOD ${mode} ${basename(rel)}`)}`]).catch(
        () => null,
      );
      return res?.code === 0;
    },
    /** Counts as deleted only when the host no longer has the file; a refused delete of a file still there is an error. */
    deleteFile: async (rel) => {
      const res = await withRetry(() =>
        ok(`delete ${rel}`, urlFor(dirname(rel) === '.' ? '' : dirname(rel), true), ['head', `quote = ${q(`-DELE ${basename(rel)}`)}`], [QUOTE_FAILED]),
      );
      if (res.code !== QUOTE_FAILED) return res;
      const check = await withRetry(() => ok(`delete ${rel}`, urlFor(rel), ['head'], [NOT_FOUND]));
      if (check.code !== NOT_FOUND) throw new Error(`delete ${rel}: the host refused and the file is still there.`);
      return res;
    },
    /** One attempt: a folder that still holds files fails, and the caller leaves it. */
    removeDir: (rel) => ok(`remove folder ${rel}`, urlFor(dirname(rel) === '.' ? '' : dirname(rel), true), ['head', `quote = ${q(`-RMD ${basename(rel)}`)}`]),
  };
}
