// Reads a built tool (dist/<id>/) and finds what can break or leak under fnx.tools/<id>/. Used by scripts/scan.mjs.
import { readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { listFiles } from './steps.mjs';
import { DIST_DIR } from './tools.mjs';

const TEXT = new Set(['.html', '.htm', '.js', '.mjs', '.css', '.json', '.webmanifest']);
const ROOT_PATHS = {
  html: /(?:src|href|action|poster|data)\s*=\s*["']\/(?!\/)([^"'#?]*)/g,
  css: /url\(\s*["']?\/(?!\/)([^"')]*)/g,
  json: /"(?:start_url|scope|src|action|url)"\s*:\s*"\/(?!\/)([^"]*)"/g,
  js: /["'`]\/(?!\/)((?:[\w.-]+\/)*[\w.-]+\.(?:js|mjs|css|wasm|png|jpe?g|svg|webp|ico|woff2?|ttf|json|html|webmanifest))["'`]/g,
};
// full addresses (https://host) and protocol-relative ones in strings ("//host"), which the page loads the same way
const URL_HOST = /(?:https?:|["'`(])\/\/([a-z0-9-]+(?:\.[a-z0-9-]+)+)/gi;

/** What one built tool holds: root paths per file, and every outside host with the files it appears in. */
export function scan(id, outside = [], dir = join(DIST_DIR, id)) {
  const rootPaths = [];
  const hosts = new Map();
  for (const file of listFiles(dir)) {
    const ext = extname(file);
    if (!TEXT.has(ext) || file.endsWith('.map')) continue;
    const text = readFileSync(join(dir, file), 'utf8');
    const kind = ext === '.css' ? 'css' : ext === '.json' || ext === '.webmanifest' ? 'json' : ext.startsWith('.htm') ? 'html' : 'js';
    for (const m of text.matchAll(ROOT_PATHS[kind])) if (!m[1].startsWith(`${id}/`)) rootPaths.push(`${file}: /${m[1]}`);
    for (const m of text.matchAll(URL_HOST)) {
      const host = m[1].toLowerCase();
      if (!hosts.has(host)) hosts.set(host, new Set());
      hosts.get(host).add(file);
    }
  }
  const listed = (host) => outside.some((o) => (o.host.startsWith('*.') ? host.endsWith(o.host.slice(1)) : host === o.host));
  return {
    rootPaths: [...new Set(rootPaths)],
    hosts: [...hosts].map(([host, files]) => ({ host, files: [...files], listed: listed(host) })).sort((a, b) => a.host.localeCompare(b.host)),
  };
}
