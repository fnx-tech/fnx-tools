// The steps a build is made of. Each one is small and checked on its own (tests/checks/steps.test.mjs).
import { execFileSync, execSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';
import AdmZip from 'adm-zip';
import { sha256, TOOLS_DIR } from './tools.mjs';

const git = (args, cwd) =>
  execFileSync('git', args, { cwd, stdio: ['ignore', 'pipe', 'inherit'] })
    .toString()
    .trim();

/** Unpacks the files under `root` of a release archive into `dir`, refusing unsafe paths. */
export function extractRelease(id, bytes, root, dir) {
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const zip = new AdmZip(bytes);
  const prefix = root ? `${root.replace(/\/$/, '')}/` : '';
  for (const e of zip.getEntries()) {
    if (e.isDirectory || !e.entryName.startsWith(prefix)) continue;
    const rel = e.entryName.slice(prefix.length);
    if (rel.startsWith('/') || rel.split('/').includes('..')) throw new Error(`${id}: the archive holds an unsafe path (${e.entryName}). Do not deploy it.`);
    zip.extractEntryTo(e, join(dir, ...rel.split('/').slice(0, -1)), false, true);
  }
}

/**
 * Fetches exactly one commit of a repository into `dir`. A moved tag or branch can never change what we get.
 * out: the build's own output folder, emptied of what an earlier build left there.
 */
export function fetchCommit(id, repo, commit, dir, out = '.') {
  // the right commit is already here (only our settings or patches changed): put its files back as fetched,
  // keeping ignored folders such as node_modules, instead of downloading everything again
  let existing = '';
  try {
    existing = existsSync(join(dir, '.git')) ? git(['rev-parse', '-q', '--verify', 'HEAD'], dir) : '';
  } catch {}
  if (existing === commit) {
    git(['checkout', '-q', '--', '.'], dir);
    git(['clean', '-q', '-f', '-d'], dir);
    // The output folder is usually ignored, so the clean above keeps it; not every build empties it.
    if (out !== '.') git(['clean', '-q', '-f', '-d', '-x', '--', out], dir);
    return;
  }
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  git(['init', '-q'], dir);
  git(['remote', 'add', 'origin', repo], dir);
  // A dead connection can leave git waiting forever (one fetch hung 39 hours): give up when the transfer stays
  // under 1 KB/s for 2 minutes, and try again. Slow but moving downloads (large repos) are left alone.
  const fetch = ['-c', 'http.lowSpeedLimit=1000', '-c', 'http.lowSpeedTime=120', 'fetch', '-q', '--depth', '1', 'origin', commit];
  for (let attempt = 1; ; attempt++) {
    try {
      git(fetch, dir);
      break;
    } catch (e) {
      if (attempt === 3) throw new Error(`${id}: could not fetch ${commit} from ${repo} after 3 tries (${e.message.split('\n')[0]}).`);
      console.warn(`warn  ${id}: fetch stalled or failed (try ${attempt} of 3); trying again.`);
    }
  }
  git(['checkout', '-q', 'FETCH_HEAD'], dir);
  const head = git(['rev-parse', 'HEAD'], dir);
  if (head !== commit) throw new Error(`${id}: fetched ${head}, expected ${commit}. Check build.commit.`);
}

/** Our changes to a tool: tools/<id>/patches/*.patch, applied in name order. */
export function patchFiles(id) {
  const dir = join(TOOLS_DIR, id, 'patches');
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith('.patch'))
    .sort()
    .map((f) => join(dir, f));
}

/**
 * Applies the patches inside `dir`. GIT_CEILING_DIRECTORIES stops git from treating a folder inside this repo
 * (a release unpacked under .cache) as part of fnx-tools, so the patch paths are read relative to `dir`.
 */
export function applyPatches(id, dir, patches = patchFiles(id)) {
  for (const p of patches) {
    try {
      execFileSync('git', ['apply', '--whitespace=nowarn', p], {
        cwd: dir,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...process.env, GIT_CEILING_DIRECTORIES: dirname(dir) },
      });
    } catch (e) {
      throw new Error(`${id}: patch ${p.split(sep).at(-1)} does not apply (${String(e.stderr).trim()}). Remake it against this version.`);
    }
  }
}

/** Runs the build commands in `dir` with the tool's extra environment. */
export function runCommands(commands, env, dir) {
  for (const cmd of commands) execSync(cmd, { cwd: dir, stdio: 'inherit', env: { ...process.env, ...env } });
}

/** Builds an ours tool inside tools/<id>/<dir> on every build (no cache: its source changes with every edit) and publishes it to dist/<id>/. */
export function buildOurs(tool, toolsDir, distDir) {
  const { dir, commands = [], env = {}, out = '.', include, exclude, entry, node, notices } = tool.build;
  if (node && process.versions.node.split('.')[0] !== String(node)) {
    console.warn(`warn  ${tool.id} is built with Node ${node}; this is Node ${process.versions.node}. If the build fails, use Node ${node}.`);
  }
  const appDir = join(toolsDir, tool.id, dir);
  if (!existsSync(appDir)) throw new Error(`${tool.id}: the app folder tools/${tool.id}/${dir} does not exist. Fix build.dir.`);
  runCommands(commands, env, appDir);
  publish(tool.id, join(appDir, out), join(distDir, tool.id), { include, exclude, entry });
  copyNotices(tool.id, appDir, join(distDir, tool.id), notices);
}

/** A fingerprint of everything that decides a source build: when it changes, the cached build is redone. */
export function buildStamp(build, patches) {
  return sha256(Buffer.from(JSON.stringify(build) + patches.map((p) => readFileSync(p, 'utf8')).join('\n')));
}

const under = (rel, dirs) => dirs.some((d) => rel === d.replace(/\/$/, '') || rel.startsWith(`${d.replace(/\/$/, '')}/`));

/** Copies a built site into dist/<id>/: only `include` when given, never `exclude`, never git folders. */
export function publish(id, from, to, { include = [], exclude = [], entry = 'index.html' } = {}) {
  if (!existsSync(from)) throw new Error(`${id}: ${from} does not exist. Fix the output folder.`);
  rmSync(to, { recursive: true, force: true });
  mkdirSync(to, { recursive: true });
  cpSync(from, to, {
    recursive: true,
    filter: (src) => {
      const rel = relative(from, src).split(sep).join('/');
      if (rel === '') return true;
      if (rel.split('/').includes('.git') || under(rel, exclude)) return false;
      if (!include.length) return true;
      // keep folders that lead to an included path, and everything under one
      return under(rel, include) || include.some((i) => i.startsWith(`${rel}/`));
    },
  });
  if (!existsSync(join(to, entry))) throw new Error(`${id}: the entry page ${entry} is not in the output. Fix entry, out or include.`);
  if (entry !== 'index.html') cpSync(join(to, entry), join(to, 'index.html'));
}

/** Copies license and notice files from the upstream's own folder next to the tool, so they ship with it. */
export function copyNotices(id, from, to, notices = []) {
  for (const n of notices) {
    if (!existsSync(join(from, n))) throw new Error(`${id}: the notice file ${n} is not in the upstream. Fix notices.`);
    cpSync(join(from, n), join(to, n.split('/').at(-1)));
  }
}

/**
 * Sent for every tool and the tools list. No Content-Security-Policy and no frame rule: tools run their own scripts and some are
 * embedded. HSTS is for this host only (no includeSubDomains, no preload). A tool's own header of the same name wins.
 */
export const ROOT_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Strict-Transport-Security': 'max-age=31536000',
};

/** Apache settings for one tool (shared hosting reads them from dist/<id>/.htaccess). */
export function htaccess(tool) {
  const { headers = {}, spa = false } = tool.serve ?? {};
  const lines = [`# Made by the build from tools/${tool.id}/tool.json. Do not edit.`];
  const names = Object.keys(headers);
  if (names.length) {
    lines.push('<IfModule mod_headers.c>');
    for (const n of names) lines.push(`  Header always set ${n} "${headers[n]}"`);
    lines.push('</IfModule>');
  }
  if (spa) {
    lines.push(
      '<IfModule mod_rewrite.c>',
      '  RewriteEngine On',
      `  RewriteBase /${tool.id}/`,
      '  RewriteCond %{REQUEST_FILENAME} !-f',
      '  RewriteCond %{REQUEST_FILENAME} !-d',
      `  RewriteRule . /${tool.id}/index.html [L]`,
      '</IfModule>',
    );
  }
  return `${lines.join('\n')}\n`;
}

/** The same settings for nginx (our Docker image includes dist/<id>/.nginx.conf). */
export function nginxConf(tool) {
  const { headers = {}, spa = false } = tool.serve ?? {};
  const lines = [`# Made by the build from tools/${tool.id}/tool.json. Do not edit.`, `location /${tool.id}/ {`];
  // A block that sets any add_header drops the ones set outside it, so the root headers are repeated here.
  for (const [n, v] of Object.entries({ ...ROOT_HEADERS, ...headers })) lines.push(`  add_header ${n} "${v}" always;`);
  lines.push(`  try_files $uri $uri/ ${spa ? `/${tool.id}/index.html` : '=404'};`, '}');
  return `${lines.join('\n')}\n`;
}

/** The one site allowed to read tools.json from the browser. */
export const TOOLS_LIST_ORIGIN = 'https://fnx.tools';

/** Text and WebAssembly types both servers compress; text/html is added by nginx itself. Images, fonts, archives and .gz/.br files stay out. */
export const COMPRESSED_TYPES = [
  'text/html',
  'text/css',
  'text/javascript',
  'application/javascript',
  'application/json',
  'application/manifest+json',
  'image/svg+xml',
  'application/xml',
  'text/xml',
  'text/plain',
  'application/wasm',
];

/** Settings for the whole of dist/: file types some hosts lack, no folder listings, our config files hidden, tools.json readable by the homepage, text compressed. */
/** The file at the root of dist that stands in for the host's own 403 page. */
export const FORBIDDEN_PAGE = '403.txt';

export const ROOT_HTACCESS = `# Made by the build. Do not edit.
Options -Indexes
AddType application/wasm .wasm
AddType text/javascript .mjs
AddType application/manifest+json .webmanifest
<FilesMatch "^\\.(nginx\\.conf|fnx-upload\\.json(\\.part)?)$">
  Require all denied
</FilesMatch>
<IfModule mod_rewrite.c>
  RewriteEngine On
  # The host's own 403 page prints the file's path on the host. The host asks for that page through these rules, so the request for it gets ${FORBIDDEN_PAGE}.
  RewriteCond %{ENV:REDIRECT_STATUS} ^403$
  RewriteRule ^ ${FORBIDDEN_PAGE} [L]
  # The tools have no start page here: fnx.tools lists them, and with nothing at the root the host shows its own advertising page.
  RewriteRule ^$ ${TOOLS_LIST_ORIGIN}/ [R=302,L]
  # The visitor's own scheme is read from Cloudflare's header; the host's variables describe Cloudflare's connection and would loop.
  RewriteCond %{HTTP:CF-Visitor} "scheme\\W+http\\W"
  RewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [R=301,L]
  # Apache's 403 for a folder with no page prints the folder's path on the host.
  RewriteCond %{REQUEST_FILENAME} -d
  RewriteCond %{REQUEST_FILENAME}/index.html !-f
  RewriteRule ^ - [R=404,L]
</IfModule>
<IfModule mod_headers.c>
  <FilesMatch "^tools\\.json$">
    Header always set Access-Control-Allow-Origin "${TOOLS_LIST_ORIGIN}"
  </FilesMatch>
${Object.entries(ROOT_HEADERS)
  .map(([n, v]) => `  Header always set ${n} "${v}"`)
  .join('\n')}
</IfModule>
<IfModule mod_deflate.c>
  AddOutputFilterByType DEFLATE ${COMPRESSED_TYPES.join(' ')}
</IfModule>
`;

/** The same tools.json header for nginx (our Docker image includes dist/.nginx.conf). */
export const ROOT_NGINX_CONF = `# Made by the build. Do not edit.
${Object.entries(ROOT_HEADERS)
  .map(([n, v]) => `add_header ${n} "${v}" always;`)
  .join('\n')}
location ~ ^/\\.fnx-upload\\.json(\\.part)?$ {
  deny all;
  return 404;
}
location = /tools.json {
${Object.entries(ROOT_HEADERS)
  .map(([n, v]) => `  add_header ${n} "${v}" always;`)
  .join('\n')}
  add_header Access-Control-Allow-Origin "${TOOLS_LIST_ORIGIN}" always;
  try_files $uri =404;
}
`;

export function writeServeFiles(tool, dir) {
  writeFileSync(join(dir, '.htaccess'), htaccess(tool));
  writeFileSync(join(dir, '.nginx.conf'), nginxConf(tool));
}

/** Every file under `dir`, as paths relative to it. */
export function listFiles(dir, base = dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? listFiles(full, base) : [relative(base, full).split(sep).join('/')];
  });
}
