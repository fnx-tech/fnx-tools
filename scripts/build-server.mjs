// Makes the folder for the `api` target. Usage: npm run build:server -- [--data-dir <folder on the host>] [--out <folder>]
import { pathToFileURL } from 'node:url';
import { buildServer } from './lib/server-build.mjs';

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const option = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
  try {
    const out = buildServer({ dataDir: option('--data-dir') ?? '', ...(option('--out') ? { out: option('--out') } : {}), warn: console.log });
    console.log(`Built ${out}. Send it with: npm run upload -- api`);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
