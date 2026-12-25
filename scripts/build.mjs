// Builds dist/: one folder per tool (dist/<id>/) and the public tools list (dist/tools.json).
// dist/ is the only thing deployed. It works as is on shared hosting (Apache reads the .htaccess files)
// and in our Docker image (nginx reads the .nginx.conf files). Usage: npm run build, or npm run build:one -- <id>
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  applyPatches,
  buildOurs,
  buildStamp,
  copyNotices,
  extractRelease,
  FORBIDDEN_PAGE,
  fetchCommit,
  patchFiles,
  publish,
  ROOT_HTACCESS,
  ROOT_NGINX_CONF,
  runCommands,
  writeServeFiles,
} from './lib/steps.mjs';
import { CACHE_DIR, DIST_DIR, download, loadTools, sha256, TOOLS_DIR } from './lib/tools.mjs';

const onlyAt = process.argv.indexOf('--only');
const only = onlyAt > -1 ? process.argv[onlyAt + 1] : null;

const all = loadTools();
// build:one checks only its own tool, so one unfinished tool does not block work on another
const broken = all.filter((t) => t.problems.length && (!only || t.folder === only));
if (broken.length) {
  for (const t of broken) for (const p of t.problems) console.error(p);
  process.exit(1);
}

const builders = {
  async hosted(tool) {
    const { url, sha256: expected, root = '', entry, include, exclude, notices } = tool.release;
    const bytes = await download(url, `${tool.id}-${tool.version}.zip`);
    const actual = sha256(bytes);
    if (actual !== expected) {
      throw new Error(`${tool.id}: the download does not match its sha256 (expected ${expected}, got ${actual}). Do not deploy it; check the release.`);
    }
    const stage = join(CACHE_DIR, 'stage', tool.id);
    extractRelease(tool.id, bytes, root, stage);
    applyPatches(tool.id, stage);
    publish(tool.id, stage, join(DIST_DIR, tool.id), { include, exclude, entry });
    copyNotices(tool.id, stage, join(DIST_DIR, tool.id), notices);
  },

  async source(tool) {
    const { repo, commit, commands = [], env = {}, out = '.', include, exclude, entry, node, notices } = tool.build;
    if (node && process.versions.node.split('.')[0] !== String(node)) {
      console.warn(`warn  ${tool.id} is built with Node ${node}; this is Node ${process.versions.node}. If the build fails, use Node ${node}.`);
    }
    const dir = join(CACHE_DIR, 'src', `${tool.id}-${commit.slice(0, 12)}`);
    const patches = patchFiles(tool.id);
    const stamp = buildStamp(tool.build, patches);
    const stampFile = join(dir, '.fnx-stamp');
    // a finished build with the same settings and patches is reused; anything else starts from a clean checkout
    if (!existsSync(stampFile) || readFileSync(stampFile, 'utf8') !== stamp) {
      fetchCommit(tool.id, repo, commit, dir, out);
      applyPatches(tool.id, dir, patches);
      runCommands(commands, env, dir);
      writeFileSync(stampFile, stamp);
    }
    publish(tool.id, join(dir, out), join(DIST_DIR, tool.id), { include, exclude: ['.fnx-stamp', ...(exclude ?? [])], entry });
    copyNotices(tool.id, dir, join(DIST_DIR, tool.id), notices);
  },

  async ours(tool) {
    buildOurs(tool, TOOLS_DIR, DIST_DIR);
  },
};

// a tool still being added (deploy: false) is only built when asked for by name
const selected = all.filter((t) => (only ? t.folder === only : t.tool.deploy !== false));
if (only && !selected.length) {
  console.error(`No tool with id "${only}". Use a folder name under tools/.`);
  process.exit(1);
}
if (!only) rmSync(DIST_DIR, { recursive: true, force: true });
mkdirSync(DIST_DIR, { recursive: true });
writeFileSync(join(DIST_DIR, '.htaccess'), ROOT_HTACCESS);
writeFileSync(join(DIST_DIR, FORBIDDEN_PAGE), '403 Forbidden\n');
writeFileSync(join(DIST_DIR, '.nginx.conf'), ROOT_NGINX_CONF);

for (const { tool } of selected) {
  const build = builders[tool.kind];
  if (!build) {
    console.log(`skip  ${tool.id} (kind "${tool.kind}" is not built yet)`);
    continue;
  }
  await build(tool);
  writeServeFiles(tool, join(DIST_DIR, tool.id));
  if (tool.icon) copyFileSync(join(TOOLS_DIR, tool.id, tool.icon), join(DIST_DIR, tool.id, tool.icon));
  console.log(`built ${tool.id} ${tool.version}`);
}

// the public list fnx-home reads: only what a visitor needs
const list = all
  .map(({ tool }) => tool)
  .filter(Boolean)
  .filter((t) => existsSync(join(DIST_DIR, t.id, 'index.html')))
  .map(({ id, name, summary, category, kind, source, license, version, dates, icon }) => ({
    id,
    path: `/${id}/`,
    icon: icon ? `/${id}/${icon}` : undefined,
    name,
    summary,
    category,
    kind,
    source,
    license,
    version,
    updated: dates.updated,
  }));
writeFileSync(join(DIST_DIR, 'tools.json'), `${JSON.stringify({ generated: new Date().toISOString(), tools: list }, null, 2)}\n`);
console.log(`dist/tools.json lists ${list.length} tool(s).`);
