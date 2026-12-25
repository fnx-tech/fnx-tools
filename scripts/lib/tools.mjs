// Reading, checking and writing the tool manifests. Everything about a tool lives in tools/<id>/tool.json.
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv from 'ajv';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const TOOLS_DIR = join(ROOT, 'tools');
export const DIST_DIR = join(ROOT, 'dist');
export const CACHE_DIR = join(ROOT, '.cache');

const schema = JSON.parse(readFileSync(join(ROOT, 'contracts', 'tool.schema.json'), 'utf8'));
const validate = new Ajv({ allErrors: true }).compile(schema);

export const today = () => new Date().toISOString().slice(0, 10);

/** Every tool folder, with its manifest and the problems found in it. */
export function loadTools() {
  return readdirSync(TOOLS_DIR)
    .filter((name) => statSync(join(TOOLS_DIR, name)).isDirectory())
    .sort()
    .map((folder) => {
      const file = join(TOOLS_DIR, folder, 'tool.json');
      if (!existsSync(file)) return { folder, file, tool: null, problems: [`tools/${folder} has no tool.json. Every tool folder has one; add it.`] };
      let tool;
      try {
        tool = JSON.parse(readFileSync(file, 'utf8'));
      } catch (e) {
        return { folder, file, tool: null, problems: [`tools/${folder}/tool.json is not valid JSON (${e.message}). Fix the file.`] };
      }
      return { folder, file, tool, problems: checkTool(folder, tool) };
    });
}

/** The rules a manifest must meet; each message names the fix. */
export function checkTool(folder, tool) {
  const where = `tools/${folder}/tool.json`;
  const problems = [];
  if (!validate(tool)) {
    for (const e of validate.errors) problems.push(`${where}: ${e.instancePath || '(top)'} ${e.message}. Match contracts/tool.schema.json.`);
    return problems;
  }
  if (['tools', 'home'].includes(tool.id)) problems.push(`${where}: the id "${tool.id}" is kept for the local test pages (dev/). Choose another id.`);
  if (tool.id !== folder) problems.push(`${where}: id "${tool.id}" differs from its folder "${folder}". The id is the folder name; rename one.`);
  const last = tool.history.at(-1);
  if (last.version !== tool.version)
    problems.push(`${where}: the last history entry is ${last.version}, the deployed version is ${tool.version}. Add the version to history.`);
  const { added, updated, checked } = tool.dates;
  if (!(added <= updated && updated <= checked)) problems.push(`${where}: dates must run added <= updated <= checked. Fix the dates.`);
  if (!existsSync(join(TOOLS_DIR, folder, 'README.md')))
    problems.push(`tools/${folder} has no README.md. Say what it is, where it comes from and what we change.`);
  if (tool.icon && !existsSync(join(TOOLS_DIR, folder, tool.icon)))
    problems.push(`${where}: icon "${tool.icon}" is not in tools/${folder}/. Add the file or remove the field.`);
  return problems;
}

/** Writes a manifest back in one stable shape, so changes read cleanly in a diff. */
export function saveTool(file, tool) {
  writeFileSync(file, `${JSON.stringify(tool, null, 2)}\n`);
}

export function sha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

/** Downloads a file once into .cache/ and returns its bytes. */
export async function download(url, cacheName) {
  mkdirSync(CACHE_DIR, { recursive: true });
  const cached = join(CACHE_DIR, cacheName);
  if (existsSync(cached)) return readFileSync(cached);
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) throw new Error(`Download failed (${res.status}) for ${url}.`);
  const bytes = Buffer.from(await res.arrayBuffer());
  writeFileSync(cached, bytes);
  return bytes;
}
