// Builds the folder for the `api` target: fnx-home/server without dev files, with config.php made from fnx-home/.server.env.
import { spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadTools, ROOT } from './tools.mjs';
import { parseEnv, SERVER_BUILD_DIR } from './upload-targets.mjs';

export const SERVER_DIR = resolve(ROOT, '..', 'fnx-home', 'server');
export const SERVER_ENV_FILE = resolve(ROOT, '..', 'fnx-home', '.server.env');
export const CARDS_DIR = resolve(ROOT, '..', 'fnx-home', 'app', 'src', 'cards');
/** Where the usage events go. */
export const MATOMO = { url: 'https://stats.fnx.tools/matomo.php', site_id: 1 };
const RENDER = join(dirname(fileURLToPath(import.meta.url)), 'config-render.php');

/** Names left out of the built folder, at any depth: tests, samples, SQL, notes, dotfiles other than .htaccess. */
export function isDevFile(name, isDir) {
  if (isDir) return name === 'tests' || name === 'node_modules' || name.startsWith('.');
  if (name === '.htaccess') return false;
  return name.startsWith('.') || /\.(md|sql|test\.php)$/.test(name) || /\.sample\./.test(name) || /Test\.php$/.test(name) || name === 'package.json';
}

function copyServer(from, to) {
  mkdirSync(to, { recursive: true });
  for (const entry of readdirSync(from, { withFileTypes: true })) {
    if (isDevFile(entry.name, entry.isDirectory())) continue;
    const source = join(from, entry.name);
    if (entry.isDirectory()) copyServer(source, join(to, entry.name));
    else cpSync(source, join(to, entry.name));
  }
}

/** The tool ids of fnx-tools and the card ids of the homepage. */
export function usageLists({ toolsList = loadTools(), cardsDir = CARDS_DIR } = {}) {
  const tools = toolsList
    .filter((t) => t.tool?.id)
    .map((t) => t.tool.id)
    .sort();
  const widgets = readdirSync(cardsDir)
    .filter((d) => existsSync(join(cardsDir, d, 'card.tsx')))
    .map((d) => /^\s{2}id:\s*'([^']+)'/m.exec(readFileSync(join(cardsDir, d, 'card.tsx'), 'utf8'))?.[1])
    .filter(Boolean)
    .sort();
  return { tools, widgets };
}

// biome-ignore lint/suspicious/noControlCharactersInRegex: refused in every value
const CONTROL = /[\u0000-\u001f\u007f]/;

/** The optional mail fields: RESEND_API_KEY and MAIL_FROM_ADDRESS, each null when empty. Problems name fields only. */
export function mailValues(vars) {
  const key = (vars.RESEND_API_KEY ?? '').trim();
  const from = (vars.MAIL_FROM_ADDRESS ?? '').trim();
  const problems = [];
  if (key && !/^re_[A-Za-z0-9_]+$/.test(key)) problems.push('RESEND_API_KEY is not a Resend key (it starts with re_).');
  if (from && !/^[^\s@<>,]+@[^\s@<>,]+$/.test(from)) problems.push('MAIL_FROM_ADDRESS is not a mail address.');
  return { problems, key: key || null, from: from || null };
}

/**
 * The values to put into the sample config, or { problems } naming fields only.
 * dataDir: the `--data-dir` value, taking the place of an empty DATA_DIR.
 */
export function configValues(vars, { dataDir = '', tools = [], widgets = [] } = {}) {
  const problems = [];
  const need = (name) => {
    const value = (vars[name] ?? '').trim();
    if (!value) problems.push(`${name} is missing or empty in fnx-home/.server.env. Fill it in.`);
    else if (CONTROL.test(value)) problems.push(`${name} has a control character.`);
    return value;
  };
  const host = need('DB_HOST');
  const name = need('DB_NAME');
  const user = need('DB_USER');
  const pass = need('DB_PASS');
  const email = need('ADMIN_EMAIL');
  const secret = need('SECRET');
  const backup = need('BACKUP_KEY');
  const data = (dataDir || vars.DATA_DIR || '').trim();
  if (!data) problems.push('DATA_DIR is empty in fnx-home/.server.env. Pass the folder with --data-dir <folder>.');
  else if (!data.startsWith('/') || CONTROL.test(data)) problems.push('DATA_DIR (or --data-dir) must be an absolute folder path.');
  if (/[;=\s]/.test(host)) problems.push('DB_HOST has a character not allowed in a database address.');
  if (/[;=\s]/.test(name)) problems.push('DB_NAME has a character not allowed in a database address.');
  if (email && !/^[^\s@]+@[^\s@]+$/.test(email)) problems.push('ADMIN_EMAIL is not a mail address.');
  if (secret && secret.length < 32) problems.push('SECRET is shorter than 32 characters.');
  if (backup && Buffer.from(backup, 'base64').length !== 32) problems.push('BACKUP_KEY is not base64 of 32 bytes.');
  const mail = mailValues(vars);
  problems.push(...mail.problems);
  if (problems.length) return { problems };
  return {
    problems,
    values: {
      secret,
      data_dir: data,
      db: { dsn: `mysql:host=${host};dbname=${name};charset=utf8mb4`, user, pass },
      admin: { email, ...(mail.from ? { mail_from: mail.from } : {}) },
      backup: { key: backup.padEnd(Math.ceil(backup.length / 4) * 4, '='), ...(mail.from ? { mail_from: mail.from } : {}) },
      ...(mail.key ? { mail: { resend_api_key: mail.key } } : {}),
      usage: { allowed_tools: tools, allowed_widgets: widgets },
      matomo: MATOMO,
    },
  };
}

/** The text of config.php, made by php so that every character is escaped the way php reads it back. */
export function renderConfig(values, sample = join(SERVER_DIR, 'config.sample.php'), php = 'php') {
  const run = spawnSync(php, [RENDER, sample], { input: JSON.stringify(values), encoding: 'utf8' });
  if (run.error) throw new Error('Could not start php.');
  if (run.status === 3) throw new Error(`The sample config still has a placeholder where no value is filled: ${run.stderr.trim().split('\n').join(', ')}.`);
  if (run.status !== 0) throw new Error('php could not make config.php from the sample.');
  return run.stdout;
}

/** The file that marks a folder as made by this tool; the upload leaves it out (the `api` target ignores it). */
export const BUILD_MARK = '.fnx-server-build';

export const isToolBuild = (dir) => existsSync(join(dir, BUILD_MARK));

/** Refuses a folder that exists, holds something, and was not made by this tool: the build deletes what is in `out`. */
function checkOut(out) {
  if (!existsSync(out)) return;
  if (!statSync(out).isDirectory()) throw new Error(`${out} is a file, not a folder. Pick another --out.`);
  if (readdirSync(out).length > 0 && !isToolBuild(out))
    throw new Error(`${out} is not empty and was not made by this tool, so it is not deleted. Pick an empty or new folder for --out.`);
}

/** Deletes a folder the tool built; any other folder is left alone. Returns true when it was deleted. */
export function removeToolBuild(dir) {
  if (!isToolBuild(dir)) return false;
  rmSync(dir, { recursive: true, force: true });
  return true;
}

/** Builds `out` from scratch. Throws a message with field names only. `warn` gets a line for what builds but will not work as hoped. */
export function buildServer({
  out = SERVER_BUILD_DIR,
  serverDir = SERVER_DIR,
  envFile = SERVER_ENV_FILE,
  dataDir = '',
  lists = usageLists(),
  php = 'php',
  warn = () => {},
} = {}) {
  if (!existsSync(envFile)) throw new Error('fnx-home/.server.env does not exist.');
  const { problems, values } = configValues(parseEnv(readFileSync(envFile, 'utf8')), { dataDir, tools: lists.tools, widgets: lists.widgets });
  if (problems.length) throw new Error(problems.join('\n'));
  if (!values.mail?.resend_api_key) {
    warn('RESEND_API_KEY is empty: mails will go through PHP mail(), which our host refuses, so no sign-in code will arrive.');
  }
  const text = renderConfig(values, join(serverDir, 'config.sample.php'), php);
  if (!statSync(serverDir).isDirectory()) throw new Error('The server folder is missing.');
  checkOut(out);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true, mode: 0o700 });
  writeFileSync(join(out, BUILD_MARK), '', { mode: 0o600 });
  copyServer(serverDir, out);
  const file = join(out, 'config.php');
  writeFileSync(file, text, { mode: 0o600 });
  chmodSync(file, 0o600);
  return out;
}
