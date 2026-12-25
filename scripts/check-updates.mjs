// Looks for new upstream versions and records when it looked (dates.checked) and what it found (dates.latest).
// With --apply it also downloads the new release, records its sha256, and updates version, dates.updated and history.
// Set GITHUB_TOKEN to avoid GitHub's limit of 60 requests an hour.
import { download, loadTools, saveTool, sha256, today } from './lib/tools.mjs';

const apply = process.argv.includes('--apply');
const headers = { Accept: 'application/vnd.github+json', ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}) };

for (const { file, tool, problems } of loadTools()) {
  if (problems.length || !tool.updates) continue;
  const res = await fetch(`https://api.github.com/repos/${tool.updates.github}/releases/latest`, { headers });
  if (!res.ok) {
    console.error(`${tool.id}: could not read the latest release (${res.status}).`);
    continue;
  }
  const release = await res.json();
  tool.dates.checked = today();
  if (release.tag_name === tool.version) {
    delete tool.dates.latest;
    saveTool(file, tool);
    console.log(`same  ${tool.id} ${tool.version}`);
    continue;
  }
  tool.dates.latest = release.tag_name;
  if (!apply || tool.kind !== 'hosted') {
    if (apply)
      console.log(
        `new   ${tool.id} ${tool.version} -> ${release.tag_name}: a source tool; set build.ref and build.commit (git ls-remote ${tool.build?.repo} refs/tags/${release.tag_name}), then build and check it.`,
      );
    saveTool(file, tool);
    console.log(`new   ${tool.id} ${tool.version} -> ${release.tag_name} (run npm run updates:apply to take it)`);
    continue;
  }
  const pattern = new RegExp(tool.updates.asset || '\\.zip$');
  const asset = release.assets.find((a) => pattern.test(a.name));
  if (!asset) {
    saveTool(file, tool);
    console.error(`${tool.id}: release ${release.tag_name} has no file matching ${pattern}. Update it by hand.`);
    continue;
  }
  const bytes = await download(asset.browser_download_url, `${tool.id}-${release.tag_name}.zip`);
  tool.version = release.tag_name;
  tool.release.url = asset.browser_download_url;
  tool.release.sha256 = sha256(bytes);
  if (tool.updates.entry) tool.release.entry = tool.updates.entry.replace('{version}', release.tag_name);
  tool.dates.updated = today();
  delete tool.dates.latest;
  tool.history.push({ version: release.tag_name, date: today() });
  saveTool(file, tool);
  console.log(`took  ${tool.id} ${release.tag_name}. Build and check it before deploying.`);
}
