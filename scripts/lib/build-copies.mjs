// Copies of the folders sent to a site, kept outside every repo, so going back is one upload of an older copy.
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';
import { hashLocal } from './upload-plan.mjs';

export const COPIES_DIR = join(homedir(), '.cache', 'fnx-upload-copies');
export const COPIES_KEPT = 3;

const same = (a, b) => {
  const x = hashLocal(a);
  const y = hashLocal(b);
  const keys = Object.keys(x);
  return keys.length === Object.keys(y).length && keys.every((k) => x[k] === y[k]);
};

/** Newest first: the names of the copies kept for one target. */
export function listCopies(name, root = COPIES_DIR) {
  const dir = join(root, name);
  return existsSync(dir) ? readdirSync(dir).sort().reverse() : [];
}

/**
 * Copies `dir` (keeping its folder name) under root/<name>/<time>/ and keeps the newest COPIES_KEPT.
 * A folder identical to the newest copy is not copied again, so running the same upload twice never pushes the previous build out.
 * Returns the copy's folder, or null when nothing was copied.
 */
export function keepCopy(name, dir, { root = COPIES_DIR, keep = COPIES_KEPT, now = () => new Date() } = {}) {
  const [newest] = listCopies(name, root);
  if (newest && same(join(root, name, newest, basename(dir)), dir)) return null;
  const stamp = now().toISOString().replace(/[:.]/g, '-');
  const target = join(root, name, stamp);
  mkdirSync(target, { recursive: true, mode: 0o700 });
  cpSync(dir, join(target, basename(dir)), { recursive: true });
  for (const old of listCopies(name, root).slice(keep)) rmSync(join(root, name, old), { recursive: true, force: true });
  return target;
}
