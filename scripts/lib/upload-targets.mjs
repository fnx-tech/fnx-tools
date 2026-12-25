// The upload targets and the reader for the FTPS logins in fnx-home/.ftps.env.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { DIST_DIR, ROOT } from './tools.mjs';

export const ENV_FILE = resolve(ROOT, '..', 'fnx-home', '.ftps.env');
export const HOME_DIST = resolve(ROOT, '..', 'fnx-home', 'app', 'dist');
export const FIELDS = ['HOST', 'PORT', 'MODE', 'USER', 'PASS', 'DIR'];

/** The folder `npm run build:server` writes: outside every repo, because it holds config.php. */
export const SERVER_BUILD_DIR = join(homedir(), '.cache', 'fnx-server-build');
export const FRAME_DIR = resolve(ROOT, '..', 'fnx-home', 'frame');

/**
 * prefix: the login in .ftps.env; several targets may share one login.
 * subfolder: the folder under the login's folder that holds this target's files ('' = the login's folder itself).
 * source: default folder to send (null = the caller must pass one).
 * refuse: top-level names that must not be in the folder; they belong to other targets under the same folder.
 * ignore: paths in the folder that are never sent.
 * folderName: the only name the sent folder may have.
 * neverDelete: old files stay online, nothing is ever removed. Otherwise only files the tool itself sent are removed.
 * keepOld: false, 'assets' (only files under a folder named `assets` that left the build stay on the host 14 days) or 'all' (every file that left stays, except pages, service workers, .htaccess and .php files); see planUpload.
 * keepCopies: a copy of each folder sent is kept outside the repo (lib/build-copies.mjs).
 * htaccessFirst: every .htaccess in the folder is sent alone before every other file, so no file arrives before the rules that protect it.
 * sendOnce: top folders whose files are sent once and then belong to the host (see planUpload).
 * secretFiles: files that get mode 600 on the host after they are sent, where the host allows it.
 * deleteSourceAfter: the folder sent is deleted after a real upload, when this tool built it.
 * createHtaccess: a folder with no .htaccess gets one that hides the list file. False where the folder sent is only part of a site that has its own .htaccess.
 */
export const TARGETS = {
  local: {
    prefix: 'LOCAL_FTPS_',
    subfolder: '',
    source: DIST_DIR,
    refuse: [],
    ignore: [],
    folderName: null,
    neverDelete: false,
    keepOld: 'all',
    keepCopies: false,
    createHtaccess: true,
    buildHint: 'Run npm run build first.',
  },
  home: {
    prefix: 'HOME_FTPS_',
    subfolder: '',
    source: HOME_DIST,
    refuse: ['server', 'api', 'widgets'],
    ignore: [],
    folderName: 'dist',
    neverDelete: false,
    keepOld: 'assets',
    keepCopies: true,
    createHtaccess: true,
    buildHint: 'Build the homepage first (npm run build in fnx-home/app).',
  },
  widgets: {
    prefix: 'HOME_FTPS_',
    subfolder: 'widgets',
    source: FRAME_DIR,
    refuse: [],
    ignore: ['README.md'],
    folderName: null,
    neverDelete: true,
    keepCopies: false,
    createHtaccess: false,
    buildHint: 'Check out the store branch and pass its folder with --from.',
  },
  api: {
    prefix: 'HOME_FTPS_',
    subfolder: 'api',
    source: SERVER_BUILD_DIR,
    refuse: [],
    ignore: ['.fnx-server-build'],
    htaccessFirst: true,
    secretFiles: ['config.php'],
    deleteSourceAfter: true,
    folderName: null,
    neverDelete: false,
    keepCopies: false,
    createHtaccess: true,
    buildHint: 'Run npm run build:server first.',
  },
  stats: {
    prefix: 'STATS_FTPS_',
    subfolder: '',
    source: null,
    refuse: [],
    ignore: [],
    folderName: null,
    neverDelete: false,
    keepCopies: false,
    createHtaccess: true,
    buildHint: 'Pass the folder to send with --from.',
  },
  data: {
    prefix: 'DATA_FTPS_',
    subfolder: '',
    source: null,
    refuse: [],
    ignore: [],
    folderName: null,
    neverDelete: false,
    // Cockpit's own settings, the authors' data and the Spaces.
    sendOnce: ['config', 'storage', '.spaces'],
    // The database must never be on the host before the files that block it.
    htaccessFirst: true,
    keepCopies: false,
    createHtaccess: true,
    buildHint: 'Pass the folder to send with --from.',
  },
};

/** Lines NAME=value; blank lines and lines starting with # are ignored. */
export function parseEnv(text) {
  const vars = {};
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq > 0) vars[line.slice(0, eq).trim()] = line.slice(eq + 1).trim();
  }
  return vars;
}

/** The file's values, with FTPS variables already in the environment taking their place. */
export function loadVars(envFile = ENV_FILE, processEnv = process.env) {
  const vars = existsSync(envFile) ? parseEnv(readFileSync(envFile, 'utf8')) : {};
  for (const [k, v] of Object.entries(processEnv)) if (k.includes('_FTPS_') && v) vars[k] = v;
  return vars;
}

/** The six fields of one prefix; problems name the field and never its value. */
export function readSettings(prefix, vars) {
  const problems = [];
  const get = {};
  for (const f of FIELDS) {
    get[f] = (vars[prefix + f] ?? '').trim();
    if (!get[f]) problems.push(`${prefix}${f} is missing in fnx-home/.ftps.env. Fill it in.`);
  }
  if (get.MODE && !['explicit', 'implicit'].includes(get.MODE)) problems.push(`${prefix}MODE must be "explicit" or "implicit".`);
  if (get.PORT && !/^\d+$/.test(get.PORT)) problems.push(`${prefix}PORT must be a number.`);
  if (problems.length) return { settings: null, problems };
  return {
    settings: { host: get.HOST, port: Number(get.PORT), mode: get.MODE, user: get.USER, pass: get.PASS, dir: get.DIR },
    problems,
  };
}

const trimSlashes = (p) => p.replace(/^\/+|\/+$/g, '');
const folderKey = (s) => `${s.host.toLowerCase()}|${s.user}|${trimSlashes(s.dir)}`;

/** The settings of one target: its login with the folder moved into the target's subfolder, so every check sees the final folder. */
export function targetSettings(name, vars, targets = TARGETS) {
  const target = targets[name];
  const { settings, problems } = readSettings(target.prefix, vars);
  if (!settings) return { settings, problems };
  const own = trimSlashes(settings.dir);
  return { settings: { ...settings, dir: [own, target.subfolder].filter(Boolean).join('/'), parentDir: target.subfolder ? own : undefined }, problems };
}

/**
 * Messages for targets that would mix their files: the same final folder, or one folder inside the other
 * where the outer target does not refuse the inner one's top-level name.
 */
export function sharedFolderProblems(byTarget, targets = TARGETS) {
  const problems = [];
  const names = Object.keys(byTarget).filter((n) => byTarget[n]);
  for (let i = 0; i < names.length; i++)
    for (let j = i + 1; j < names.length; j++) {
      const [a, b] = [names[i], names[j]];
      const [ka, kb] = [folderKey(byTarget[a]), folderKey(byTarget[b])];
      if (ka === kb) {
        problems.push(`Targets "${a}" and "${b}" use the same host, user and folder. Each site needs its own folder.`);
        continue;
      }
      const [whoA, whoB] = [ka.split('|'), kb.split('|')];
      if (whoA[0] !== whoB[0] || whoA[1] !== whoB[1]) continue;
      for (const [outer, inner, po, pi] of [
        [a, b, whoA[2], whoB[2]],
        [b, a, whoB[2], whoA[2]],
      ]) {
        const rest = po ? pi.slice(po.length) : `/${pi}`;
        if (!pi.startsWith(po) || !rest.startsWith('/')) continue;
        const top = rest.split('/')[1];
        if (!targets[outer]?.refuse?.includes(top))
          problems.push(`Target "${inner}" sits inside the folder of "${outer}", which does not refuse "${top}". "${outer}" could remove its files.`);
      }
    }
  return problems;
}

/** The folder to send for a target: the default or `from`, checked against the target's lock. */
export function resolveSource(name, from) {
  const target = TARGETS[name];
  const dir = from ? resolve(from) : target.source;
  const problems = [];
  if (!dir) return { dir: null, problems: [`Target "${name}" has no default folder. ${target.buildHint}`] };
  if (target.folderName && basename(dir) !== target.folderName)
    problems.push(`Target "${name}" only sends a folder named "${target.folderName}"; got "${basename(dir)}".`);
  if (!existsSync(dir) || !statSync(dir).isDirectory()) problems.push(`The folder ${dir} does not exist. ${target.buildHint}`);
  return { dir, problems };
}
