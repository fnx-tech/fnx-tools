# IT Tools

A collection of small tools for developers: converters, generators, formatters, checkers and cheat sheets, all running in the browser.

- Upstream: https://github.com/sharevb/it-tools (GPL-3.0), the actively maintained fork of the original IT Tools by Corentin Thomasset (https://github.com/CorentinTh/it-tools, https://it-tools.tech). The fork adds many tools to the original. Credits to both stay in the app.
- Kind: source. Branch `chore/all-my-stuffs` (the fork's default branch, it has no releases), built at the commit `bb00dcb8de1e0e9f7da835ac6479342a371bf29d` of 2026-10-18. Version label: `2026-10-18-bb00dcb` (commit date and short id). To update, take the branch's new tip with `git ls-remote`, change `build.commit` and `version`, rebuild.
- Node 24 (`build.node`, the upstream's `engines`; the build also runs on Node 22 with a warning). Package manager: pnpm 12.6.0 (the upstream's `devEngines`). Output folder: `dist`.

## Tools in the build

All of them, none removed: 474 tool modules in `src/tools/` (the app's own list; `tools-filter.json` is empty, so none is hidden), plus the home page, settings and about pages.

## How it is built

1. `npm install --prefix ../.pnpm-12.6.0 pnpm@12.6.0`: installs pnpm next to the checkout. `npx pnpm@12.6.0` does not work inside the checkout, because npm refuses the upstream's `devEngines.packageManager` (`pnpm`).
2. `pnpm install --ignore-scripts --frozen-lockfile`: the same as the upstream's Dockerfile.
3. `pnpm build` (`vite build`) with the environment below.

Environment (`build.env`):

- `BASE_URL=/it-tools/`: the upstream's own setting. The bundle uses relative URLs and one `<base href>` in `index.html`; `BASE_URL` fills that tag at build time (the upstream's Docker image rewrites it at run time instead). The router (`createWebHistory`) and the service worker registration both read the base from that tag, so the app and its service worker are scoped to `/it-tools/`. No patch was needed for the base path.
- `VITE_TRACKER_ENABLED=false`: switches the analytics off (see below).
- `VITE_VERCEL_ENV=production`: as in the upstream's Dockerfile (hides the developer-only demo pages).
- `CI=true`, `NODE_OPTIONS=--max-old-space-size=8192`.

`serve.spa: true`: the app routes in the browser (`/it-tools/<tool-name>`), so any path that is not a file gets `index.html`. `serve.headers` are the two the upstream's own nginx config sends (`Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Embedder-Policy: require-corp`), which the WebAssembly tools (threads, SharedArrayBuffer) need. Everything the app loads is from its own folder or the addresses listed below, so the embedder policy should not block anything; the browser check should confirm it.

The notice file shipped with the tool is the upstream `LICENSE` (GPL-3.0). The build is about 185 MB (2051 files in `assets/`, most of it WebAssembly and tool chunks that load only when a tool is opened; the service worker precaches only the app shell, about 950 KiB).

## Changes we make

- `001-curlconverter-wasm-under-base-path.patch`: the cURL converter's library (`curlconverter`, browser build) asks for `/tree-sitter.wasm` and `/tree-sitter-bash.wasm` at the site root, which would 404 on fnx.tools. The patch adds a small Vite plugin in `vite.config.ts` that rewrites those two paths in the library to resolve against the page's `<base href>`; the wasm files are already shipped from `public/`. It fails the build if the library stops having those paths. (A normal `pnpm patch` of the dependency would change the lock file's patch hash and break `--frozen-lockfile`.)

## Analytics

The original's Plausible analytics (`src/plugins/plausible.plugin.ts`, `@plausible-analytics/tracker`) is in the code but off unless `VITE_TRACKER_ENABLED=true` and `VITE_PLAUSIBLE_DOMAIN` is set. Neither is set, and we set the first one to `false` explicitly, so the plugin hands the app a no-op instance and never calls `init`. The tracker library is still in the bundle (it has an unused default address, `plausible.io`); nothing contacts it. No other analytics or error reporting (Google Analytics, Sentry, umami, Vercel) is in the source. This is done by the upstream's own settings, no patch.

## What we keep

Credits, the about page, the author links, the GitHub links and the "Buy me a coffee" button of the author (`www.buymeacoffee.com/sharevb`, top bar). The upstream's optional follow and sponsor banners are off by default (`VITE_SHOW_BANNER`, `VITE_SHOW_SPONSOR_BANNER`) and we leave them as they are. No ads or affiliate links in the app (the string `redirectingat.com` in the build is an entry in the URL cleaner tool's list of tracking hosts, not a link).

## Language

The app has its own language setting with 20 languages, Arabic (`ar`) included, with right-to-left support handled by the app. We add or change no translations. How complete the Arabic text is, was not checked (the Arabic file has about 10,000 lines against the English one).

## Outside addresses

Listed in `tool.json` under `outside`. The app itself loads nothing from outside on page load. Contact happens only when a visitor uses the tool concerned: lookups (DNS, WHOIS, IP info, public IP), template downloads (gitignore, gitattributes), JSON schema catalog, map tiles, Google fonts in two tools, the AI models of three tools (Hugging Face), and files loaded from jsDelivr (code editor, OCR, ffmpeg, ONNX runtime, exchange rates, IP data). `My IP` asks ipify on opening. The short URL expander sends the typed link to `cors.outils-libre.org` by default.

The scan also finds many other hosts (documentation links, cheat sheet text, license and namespace URLs, DNS server lists, example domains in sample data); those are text, not requests. Tools that fetch an address the visitor types (for example the short URL expander, HTTP tools) contact whatever that address is.

## Root paths

The scan reports 10 paths that are not requests: `flexSearch` node-only worker paths, Monaco worker virtual file names, sample paths in the restic command generator, and a `/` link in the visual subnet calculator's own page (`visualsubnetcalc/calc.html`, its "home" link, which goes to the fnx.tools root rather than the tool).

Icon: from `logo.svg`, © the authors, under the tool's license (GPL-3.0).
