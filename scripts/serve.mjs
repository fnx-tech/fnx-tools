// Serves dist/ the two ways it is deployed, so every tool is checked both ways:
//   http://127.0.0.1:7799/<id>/  nginx, as in our Docker image
//   http://127.0.0.1:7798/<id>/  Apache with .htaccess, as on shared hosting
//   http://127.0.0.1:8085/v9/    LiveCodes' sandbox, which LiveCodes itself looks for when opened on 127.0.0.1
// Manual start only: the containers never restart by themselves (--restart no); npm run serve -- --stop removes all three.
// Ports 7799, 7798 and 8085 only; nothing here uses 80 or 443, so other local servers are not touched.
// Needs Docker; on Windows it uses Docker inside WSL. Usage: npm run serve | npm run serve -- --stop | npm run image
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { CACHE_DIR, DIST_DIR, ROOT } from './lib/tools.mjs';

const onWindows = process.platform === 'win32';
const docker = (args, opts = {}) => execFileSync(onWindows ? 'wsl' : 'docker', onWindows ? ['docker', ...args] : args, { stdio: 'inherit', ...opts });
// Docker inside WSL needs Linux paths (/mnt/c/...)
const hostPath = (p) =>
  onWindows
    ? execFileSync('wsl', ['wslpath', '-a', p.replaceAll('\\', '/')])
        .toString()
        .trim()
    : p;

const NGINX = 'fnx-tools-nginx';
const APACHE = 'fnx-tools-apache';
const SANDBOX = 'fnx-tools-livecodes-sandbox';
const stop = () => {
  for (const name of [NGINX, APACHE, SANDBOX]) docker(['rm', '-f', name], { stdio: 'ignore' });
};

if (process.argv.includes('--stop')) {
  stop();
  console.log('Stopped.');
  process.exit(0);
}
if (!existsSync(join(DIST_DIR, 'tools.json'))) {
  // serve anyway: the home and index work at once, and each tool shows up as soon as it is built
  mkdirSync(DIST_DIR, { recursive: true });
  console.warn('dist/ has no tools yet; they appear as npm run build adds them.');
}
if (process.argv.includes('--image')) {
  docker(['build', '-f', `${hostPath(ROOT)}/docker/Dockerfile`, '-t', 'fnx-tools:local', hostPath(ROOT)]);
  console.log('Built the image fnx-tools:local.');
  process.exit(0);
}

stop();
const dist = hostPath(DIST_DIR);
const conf = `${hostPath(ROOT)}/docker/nginx.conf`;
// a temporary index of the built tools, for testing only: mounted at /tools/, never part of dist/
const devIndex = `${hostPath(ROOT)}/dev`;
docker([
  'run',
  '-d',
  '--restart',
  'no',
  '--name',
  NGINX,
  '-p',
  '7799:80',
  '-v',
  `${dist}:/usr/share/nginx/html:ro`,
  '-v',
  `${conf}:/etc/nginx/conf.d/default.conf:ro`,
  '-v',
  `${devIndex}:/srv/dev:ro`,
  '-v',
  `${hostPath(ROOT)}/docker/dev-index.nginx.conf:/etc/nginx/fnx-test/dev.conf:ro`,
  'nginx:1.30-alpine',
]);
docker(['build', '-q', '-t', 'fnx-tools-shared-hosting', '-f', `${hostPath(ROOT)}/docker/shared-hosting.Dockerfile`, `${hostPath(ROOT)}/docker`]);
docker([
  'run',
  '-d',
  '--restart',
  'no',
  '--name',
  APACHE,
  '-p',
  '7798:80',
  '-v',
  `${dist}:/usr/local/apache2/htdocs:ro`,
  '-v',
  `${devIndex}:/srv/dev:ro`,
  'fnx-tools-shared-hosting',
]);
// LiveCodes runs code in a sandbox on a second address. Online it uses the authors' public one (https), which cannot
// load files from a local http address, so on 127.0.0.1 LiveCodes looks for its sandbox here instead. Test only.
// The two files come from live-codes/livecodes-sandbox (MIT) at a pinned commit.
const SANDBOX_COMMIT = '32c34b559bf33b342c83292978a49f9841542c10';
const sandboxDir = join(CACHE_DIR, `livecodes-sandbox-${SANDBOX_COMMIT.slice(0, 12)}`);
if (!existsSync(join(sandboxDir, 'v9', 'compiler.html'))) {
  mkdirSync(join(sandboxDir, 'v9'), { recursive: true });
  for (const f of ['index.html', 'compiler.html']) {
    const res = await fetch(`https://raw.githubusercontent.com/live-codes/livecodes-sandbox/${SANDBOX_COMMIT}/dist/v9/${f}`);
    if (!res.ok) throw new Error(`Could not fetch the LiveCodes sandbox file ${f} (${res.status}).`);
    writeFileSync(join(sandboxDir, 'v9', f), await res.text());
  }
}
docker(['run', '-d', '--restart', 'no', '--name', SANDBOX, '-p', '8085:80', '-v', `${hostPath(sandboxDir)}:/usr/share/nginx/html:ro`, 'nginx:1.30-alpine']);

console.log('Index of the built tools:  http://127.0.0.1:7799/tools/');
console.log('nginx (Docker image):     http://127.0.0.1:7799/<id>/');
console.log('Apache (shared hosting):  http://127.0.0.1:7798/<id>/');
console.log('LiveCodes sandbox (test): http://127.0.0.1:8085/v9/');
console.log('Stop with: npm run serve -- --stop');
