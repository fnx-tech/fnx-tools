// Reads a built tool (dist/<id>/) and lists what can break or leak under fnx.tools/<id>/:
// 1. root paths (/assets/x.js) that point outside the tool's folder, and
// 2. outside addresses written in its files, marked when tool.json lists them under "outside".
// Addresses in files are not always contacted (licences, docs links); the browser check decides. Usage: npm run scan -- <id>
import { scan } from './lib/scan.mjs';
import { loadTools } from './lib/tools.mjs';

const id = process.argv[2];
const entry = loadTools().find((t) => t.folder === id);
if (!entry) {
  console.error('Usage: npm run scan -- <id> (a folder under tools/, built into dist/ first).');
  process.exit(1);
}
const { rootPaths, hosts } = scan(id, entry.tool?.outside);
console.log(`Root paths outside /${id}/ (${rootPaths.length}):`);
for (const p of rootPaths.slice(0, 50)) console.log(`  ${p}`);
if (rootPaths.length > 50) console.log(`  ...and ${rootPaths.length - 50} more`);
console.log(`\nOutside addresses in the files (${hosts.length}); "listed" = in tool.json outside:`);
for (const h of hosts)
  console.log(`  ${h.listed ? 'listed ' : 'NEW    '} ${h.host}  (${h.files.length} file${h.files.length > 1 ? 's' : ''}, e.g. ${h.files[0]})`);
