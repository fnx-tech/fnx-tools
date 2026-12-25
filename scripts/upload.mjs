// Sends a built folder to its FTPS host, only what changed. Usage: npm run upload -- <local|home|widgets|api|stats|data> [--dry-run] [--from <folder>] [--yes]
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { pathToFileURL } from 'node:url';
import { keepCopy } from './lib/build-copies.mjs';
import { createFtps } from './lib/ftps.mjs';
import { hostCheck } from './lib/host-check.mjs';
import { guardedHtaccess } from './lib/list-guard.mjs';
import { removeToolBuild } from './lib/server-build.mjs';
import { sha256 } from './lib/tools.mjs';
import { hashLocal, LIST_FILE, parseListFull, planUpload, sendGroup, serializeList } from './lib/upload-plan.mjs';
import { loadVars, resolveSource, sharedFolderProblems, TARGETS, targetSettings } from './lib/upload-targets.mjs';

const SAVE_EVERY = 25;
const SHOW = 200;
// Each file is its own curl login (curl does not keep an encrypted FTP connection); one at a time is about one file a second on the host.
// With more at once the host may refuse connections, the site's own visitors included.
// FNX_UPLOAD_PARALLEL=1 sends one file at a time: a long upload at 3 makes the shared host refuse visitors.
const PARALLEL = Math.min(3, Math.max(1, Number(process.env.FNX_UPLOAD_PARALLEL) || 3));
const GROUPS = [0, 1, 2];

/** Runs work on every item, PARALLEL at a time; the first failure stops new items from starting and is thrown. */
async function inParallel(items, work) {
  let next = 0;
  let failed = null;
  const worker = async () => {
    while (!failed && next < items.length) {
      const item = items[next++];
      try {
        await work(item);
      } catch (e) {
        failed ??= e;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(PARALLEL, items.length) }, worker));
  if (failed) throw failed;
}

function show(log, title, items) {
  log(`${title} (${items.length})`);
  for (const p of items.slice(0, SHOW)) log(`  ${p}`);
  if (items.length > SHOW) log(`  ...and ${items.length - SHOW} more`);
}

/**
 * The upload itself, callable by the daily widget job.
 * ops: the named operations of lib/ftps.mjs; dir: the folder to send.
 * confirm: optional (plan) => boolean, asked before anything is sent.
 * ignore: paths in the folder that are never sent. protectList: { create } makes the sent .htaccess deny the list file (lib/list-guard.mjs).
 * htaccessFirst: every .htaccess, the top one first, is sent alone before any other file. secretFiles: sent files that then get mode 600 where `ops.setMode` allows it.
 * keepOld: false, 'assets' or 'all': which files that left the build stay on the host 14 days (see planUpload); now: the clock, for tests.
 * beforeSend: optional () => void, run after the confirmation and before the first file is sent.
 * onModeRefused: optional async (paths) => void, run once after the files are sent when the host refused SITE CHMOD for some of `secretFiles`;
 * if it throws, the upload says loudly that the lock is not done.
 * Returns { sent, removed, unchanged } counts.
 */
export async function upload({
  ops,
  dir,
  refuse = [],
  ignore = [],
  neverDelete = false,
  sendOnce = [],
  htaccessFirst = false,
  secretFiles = [],
  protectList = null,
  keepOld = false,
  now = () => new Date(),
  dryRun = false,
  confirm,
  beforeSend,
  onModeRefused,
  log = console.log,
}) {
  const local = hashLocal(dir);
  for (const path of ignore) delete local[path];
  const replaced = protectList ? guardedHtaccess(dir, protectList.create) : null;
  if (replaced !== null) local['.htaccess'] = sha256(Buffer.from(replaced));
  const text = await ops.readFile(LIST_FILE);
  const listed = text === null ? null : parseListFull(text.toString('utf8'));
  const remote = listed?.files ?? null;
  if (replaced !== null && !existsSync(join(dir, '.htaccess')) && !remote?.['.htaccess'] && (await ops.readFile('.htaccess')) !== null)
    throw new Error(
      'The host already has an .htaccess that this tool did not send, and this target would replace it. Nothing was sent. Put its rules into an .htaccess in the folder to send, or remove it on the host, then run again.',
    );
  const plan = planUpload({ local, remote, refuse, neverDelete, keepOld, sendOnce, gone: listed?.gone, today: now() });
  log(remote ? `Host list found: ${Object.keys(remote).length} files.` : 'No list on the host: first run, everything is sent, nothing is removed.');
  show(
    log,
    dryRun ? 'Would send' : 'To send',
    plan.send.map((f) => f.path),
  );
  show(log, dryRun ? 'Would remove' : 'To remove', plan.remove);
  show(log, 'Kept on the host for now (left the build)', plan.kept);
  log(`Unchanged ${plan.unchanged.length}`);
  const counts = { sent: 0, removed: 0, unchanged: plan.unchanged.length };
  const modeRefused = [];
  if (dryRun) {
    log(`Dry run: would send ${plan.send.length}, would remove ${plan.remove.length}, unchanged ${plan.unchanged.length}.`);
    return counts;
  }
  if (confirm && !(await confirm(plan))) throw new Error('Cancelled. Nothing was sent.');

  beforeSend?.();
  const tmp = mkdtempSync(join(tmpdir(), 'fnx-upload-'));
  if (replaced !== null) writeFileSync(join(tmp, 'htaccess'), replaced);
  const sourceOf = (path) => (path === '.htaccess' && replaced !== null ? join(tmp, 'htaccess') : join(dir, ...path.split('/')));
  const state = { ...(remote ?? {}) };
  const goneState = { ...plan.gone };
  // One save at a time: two parallel saves would write the same .part file on the host.
  let saving = Promise.resolve();
  const saveList = () => {
    saving = saving
      .catch(() => {})
      .then(async () => {
        const file = join(tmp, 'list.json');
        writeFileSync(file, serializeList(state, goneState));
        await ops.sendFile(LIST_FILE, file);
      });
    return saving;
  };
  try {
    try {
      const sendOne = async ({ path, hash }) => {
        await ops.sendFile(path, sourceOf(path));
        state[path] = hash;
        counts.sent++;
        if (counts.sent % SAVE_EVERY === 0) await saveList();
        if (secretFiles.includes(path) && ops.setMode) {
          const done = await ops.setMode(path, '600');
          if (!done) modeRefused.push(path);
          log(
            done
              ? `${path}: mode 600 set on the host.`
              : `${path}: the host did not allow SITE CHMOD, so it keeps the host's default mode.${onModeRefused ? ' Locking it another way now.' : ' Set 600 by hand.'}`,
          );
        }
      };
      const first = htaccessFirst ? plan.send.filter((file) => file.path.split('/').at(-1) === '.htaccess').sort((x, y) => x.path.length - y.path.length) : [];
      for (const file of first) await sendOne(file);
      const rest = plan.send.filter((file) => !first.includes(file));
      for (const group of GROUPS)
        await inParallel(
          rest.filter((file) => sendGroup(file.path) === group),
          sendOne,
        );
    } catch (e) {
      // keep what was confirmed so the next run resumes from here
      if (counts.sent) await saveList().catch(() => {});
      throw new Error(`Stopped after ${counts.sent} of ${plan.send.length} files: ${e.message} Run the same command again to finish.`);
    }
    if (counts.sent || !remote || serializeList({}, plan.gone) !== serializeList({}, listed.gone)) await saveList();
    if (modeRefused.length && onModeRefused) {
      try {
        await onModeRefused(modeRefused);
        log(`${modeRefused.join(', ')}: locked to 600 through the host check.`);
      } catch (e) {
        log(
          `!!! ${modeRefused.join(', ')} IS NOT LOCKED: it has the host's default mode and other accounts on the host may read it. Run now: npm run host:check -- lock (${e.message})`,
        );
      }
    }

    const dirs = new Set();
    for (const path of plan.remove) {
      const parts = path.split('/').slice(0, -1);
      for (let i = parts.length; i > 0; i--) dirs.add(parts.slice(0, i).join('/'));
    }
    try {
      await inParallel(plan.remove, async (path) => {
        await ops.deleteFile(path);
        delete state[path];
        delete goneState[path];
        counts.removed++;
        if (counts.removed % SAVE_EVERY === 0) await saveList();
      });
    } catch (e) {
      if (counts.removed) await saveList().catch(() => {});
      throw new Error(`Stopped after removing ${counts.removed} of ${plan.remove.length} files: ${e.message} Run the same command again to finish.`);
    }
    const kept = Object.keys(state);
    const emptied = [...dirs].filter((d) => !kept.some((p) => p.startsWith(`${d}/`))).sort((a, b) => b.length - a.length);
    for (const d of emptied) await ops.removeDir(d).catch(() => {});
    if (plan.remove.length) await saveList();
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  log(`Sent ${counts.sent}, removed ${counts.removed}, unchanged ${counts.unchanged}.`);
  return counts;
}

/** Throws unless the answer of the host check's `lock` action shows config.php at mode 600 and readable by the server. */
export function checkLocked(data) {
  if (!data.found) throw new Error('config.php was not found on the host');
  if (!data.owned) throw new Error('config.php belongs to another user on the host');
  if (!data.changed || data.mode !== '600') throw new Error(`config.php is at mode ${String(data.mode)}`);
  if (!data.readable) throw new Error('the server can no longer read config.php');
}

/** One named target from .ftps.env (or the environment). */
export async function runTarget(name, { from, dryRun = false, yes = false, log = console.log, vars = loadVars(), curl, copiesDir, fetcher } = {}) {
  const target = TARGETS[name];
  if (!target) throw new Error(`Unknown target "${name}". Use one of: ${Object.keys(TARGETS).join(', ')}.`);
  const all = {};
  let own;
  for (const n of Object.keys(TARGETS)) {
    const r = targetSettings(n, vars);
    all[n] = r.settings;
    if (n === name) own = r;
  }
  const { dir, problems: sourceProblems } = resolveSource(name, from);
  const problems = [...own.problems, ...sourceProblems];
  if (!own.problems.length) problems.push(...sharedFolderProblems(all).filter((m) => m.includes(`"${name}"`)));
  if (problems.length) throw new Error(problems.join('\n'));
  if (!dryRun && !yes && !process.stdin.isTTY) throw new Error('Not run by a person: pass --yes to send without asking.');

  log(`Target ${name}: ${own.settings.host}, folder ${dir}`);
  const confirm =
    dryRun || yes
      ? undefined
      : async (plan) => {
          const rl = createInterface({ input: process.stdin, output: process.stdout });
          const answer = await rl.question(`Send ${plan.send.length} files and remove ${plan.remove.length} on ${own.settings.host}? (y/n) `);
          rl.close();
          return answer.trim().toLowerCase() === 'y';
        };
  const ops = createFtps(own.settings, curl ? { curl } : {});
  const beforeSend = target.keepCopies ? () => keepCopy(name, dir, copiesDir ? { root: copiesDir } : {}) : undefined;
  const counts = await upload({
    ops,
    dir,
    refuse: target.refuse,
    ignore: target.ignore,
    neverDelete: target.neverDelete,
    sendOnce: target.sendOnce,
    htaccessFirst: target.htaccessFirst,
    secretFiles: target.secretFiles,
    protectList: { create: target.createHtaccess },
    keepOld: target.keepOld,
    dryRun,
    confirm,
    beforeSend,
    onModeRefused: target.secretFiles?.includes('config.php')
      ? async () => checkLocked((await hostCheck('lock', { vars, curl, fetcher, log })).data)
      : undefined,
    log,
  });
  if (target.deleteSourceAfter && !dryRun && removeToolBuild(dir)) log(`Deleted the build folder ${dir}: it held the host logins.`);
  return counts;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const name = args.find((a) => !a.startsWith('--') && args[args.indexOf(a) - 1] !== '--from');
  const fromAt = args.indexOf('--from');
  if (!name) {
    console.error('Usage: npm run upload -- <local|home|widgets|api|stats|data> [--dry-run] [--from <folder>] [--yes]');
    process.exit(1);
  }
  try {
    await runTarget(name, { from: fromAt >= 0 ? args[fromAt + 1] : undefined, dryRun: args.includes('--dry-run'), yes: args.includes('--yes') });
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
