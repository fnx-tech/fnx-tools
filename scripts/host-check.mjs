// The way to learn the host's facts. Usage: npm run host:check -- <facts|schema|mail|lock> [--data-dir <folder on the host>]
import { pathToFileURL } from 'node:url';
import { hostCheck } from './lib/host-check.mjs';

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const at = args.indexOf('--data-dir');
  const action = args.find((a, i) => !a.startsWith('--') && args[i - 1] !== '--data-dir');
  try {
    await hostCheck(action, { dataDir: at >= 0 ? args[at + 1] : '' });
  } catch (e) {
    console.error(e.message);
    process.exit(e.removalFailed ? 2 : 1);
  }
}
