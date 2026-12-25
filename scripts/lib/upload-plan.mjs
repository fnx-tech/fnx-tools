// Compares the local folder with the list the host keeps of what we sent. No network.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { listFiles } from './steps.mjs';
import { sha256 } from './tools.mjs';

export const LIST_FILE = '.fnx-upload.json';
// Pages that point at other files go after every other file, and the service worker after the pages,
// so a visitor never gets a page whose files are not there yet, nor a new service worker beside an old page.
const PAGE_FILES = new Set(['manifest.json', 'manifest.webmanifest', 'tools.json']);
const WORKERS = new Set(['sw.js', 'service-worker.js', 'serviceworker.js']);

/** Days a file that left the build stays on a target that keeps old assets. */
export const KEEP_DAYS = 14;
const DAY_MS = 86_400_000;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Every file under `dir` with its SHA-256, as { path: hash }. */
export function hashLocal(dir) {
  const files = {};
  for (const path of listFiles(dir)) files[path] = sha256(readFileSync(join(dir, ...path.split('/'))));
  return files;
}

export function checkPath(path) {
  // control characters would break the curl config and FTP commands
  // biome-ignore lint/suspicious/noControlCharactersInRegex: that is exactly what is refused
  if (path.startsWith('/') || path.split('/').includes('..') || path.includes('\\') || /[\u0000-\u001f]/.test(path))
    throw new Error(`Refusing the path "${path}": it leaves the site folder or has odd characters.`);
}

/** The host's list as { files: { path: hash }, gone: { path: date it left the build } }; an older list has no `gone`. */
export function parseListFull(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`${LIST_FILE} on the host is not valid JSON. Fix or delete it on the host.`);
  }
  if (!data || typeof data.files !== 'object' || Array.isArray(data.files))
    throw new Error(`${LIST_FILE} on the host has no "files" list. Fix or delete it on the host.`);
  for (const [p, h] of Object.entries(data.files)) {
    checkPath(p);
    if (typeof h !== 'string') throw new Error(`${LIST_FILE} on the host has a bad hash for "${p}".`);
  }
  const gone = data.gone ?? {};
  if (typeof gone !== 'object' || Array.isArray(gone)) throw new Error(`${LIST_FILE} on the host has a bad "gone" list. Fix or delete it on the host.`);
  for (const [p, d] of Object.entries(gone)) {
    checkPath(p);
    if (typeof d !== 'string' || !DATE.test(d) || Number.isNaN(Date.parse(d))) throw new Error(`${LIST_FILE} on the host has a bad date for "${p}".`);
  }
  return { files: data.files, gone };
}

export const parseList = (text) => parseListFull(text).files;

const byPath = (object) => Object.fromEntries(Object.entries(object).sort(([a], [b]) => a.localeCompare(b)));

export function serializeList(files, gone = {}) {
  const list = { version: 1, files: byPath(files), ...(Object.keys(gone).length ? { gone: byPath(gone) } : {}) };
  return `${JSON.stringify(list, null, 2)}\n`;
}

/** 0: every other file, 1: pages (every .html file, the manifests and tools.json), 2: the service workers. A later group is sent only after the one before it was sent whole. */
export function sendGroup(path) {
  const name = path.split('/').pop();
  if (WORKERS.has(name)) return 2;
  return name.endsWith('.html') || PAGE_FILES.has(name) ? 1 : 0;
}

const underAssets = (path) => path.split('/').slice(0, -1).includes('assets');

/** A file that must not outlive the build that dropped it: a page or service worker would point at files that are gone, and the server's own rules and scripts keep running. */
const leavesAtOnce = (path) => sendGroup(path) > 0 || path.split('/').pop() === '.htaccess' || path.endsWith('.php');

const keeps = (keepOld, path) => (keepOld === 'assets' ? underAssets(path) : keepOld === 'all' && !leavesAtOnce(path));

/**
 * local: { path: hash }; remote: the host's list as { path: hash }, or null when the host has none.
 * Returns { send: [{path, hash}], remove: [path], unchanged: [path] }.
 * remove is empty when there is no host list or the target never deletes.
 * keepOld: false removes every file that left the build at once. 'assets': a file under a folder named `assets` that left stays KEEP_DAYS days, every other one goes at once.
 * 'all': every file that left stays KEEP_DAYS days except pages, service workers, .htaccess and .php files, which go at once.
 * gone: the host list's { path: date it left }. The result's `gone` is the list to keep, `kept` the files that stay on the host for now.
 * sendOnce: top folders the program on the host writes in: a file there is sent when it was never sent, then neither overwritten nor removed.
 */
export function planUpload({ local, remote, refuse = [], neverDelete = false, keepOld = false, sendOnce = [], gone = {}, today = new Date() }) {
  const paths = Object.keys(local);
  if (!paths.length) throw new Error('The folder to send is empty. Stopping: a deploy of nothing is almost certainly the wrong folder.');
  for (const p of paths) {
    checkPath(p);
    if (p === LIST_FILE) throw new Error(`The folder contains ${LIST_FILE}, which the tool keeps for itself.`);
    const top = p.split('/')[0];
    if (refuse.includes(top)) throw new Error(`The folder has a top-level "${top}", which this target never sends. Stopping.`);
  }
  const once = (path) => sendOnce.includes(path.split('/')[0]);
  const send = [];
  const unchanged = [];
  for (const path of paths) {
    if (remote && (remote[path] === local[path] || (once(path) && path in remote))) unchanged.push(path);
    else send.push({ path, hash: local[path] });
  }
  send.sort((a, b) => sendGroup(a.path) - sendGroup(b.path) || a.path.localeCompare(b.path));
  const left = remote
    ? Object.keys(remote)
        .filter((p) => !(p in local))
        .sort()
    : [];
  const date = new Date(today).toISOString().slice(0, 10);
  const remove = [];
  const kept = [];
  const nextGone = {};
  for (const path of left) {
    if (neverDelete || once(path)) continue;
    if (!keeps(keepOld, path)) remove.push(path);
    else {
      nextGone[path] = gone[path] ?? date;
      if (Date.parse(date) - Date.parse(nextGone[path]) >= KEEP_DAYS * DAY_MS) remove.push(path);
      else kept.push(path);
    }
  }
  return { send, remove, unchanged, kept, gone: nextGone };
}
