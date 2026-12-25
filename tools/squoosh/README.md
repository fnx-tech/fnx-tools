# Squoosh

Make images smaller, resize them and change their format (MozJPEG, WebP, AVIF, JPEG XL, OxiPNG and more), with a side-by-side preview. Everything runs in the visitor's browser (WebAssembly); images are never uploaded.

- Upstream: https://github.com/GoogleChromeLabs/squoosh (Apache-2.0, by Google Chrome Labs).
- Kind: source. The upstream has no releases (last tag `v1.12.0`, 2020), so we build branch `dev` at one exact commit, `e8d35e0fb66eb16eff6fe8fc773eabcbb7128de3` (2024-08-19). Version label: `<commit date>-<7 chars>` = `2024-08-19-e8d35e0`.
- Language: English only (the upstream has no translations; we add none).
- Node: the upstream's `.nvmrc` says 20.16.0 (`build.node: "20"`). The builder warns on Node 22; the build works on 22.

## How it is built

`build.commands`: `npm ci`, then `npm run build` (rollup, then `lib/move-output.js`, which leaves the site in `build/`). The WebAssembly codecs are prebuilt and committed in the upstream (`codecs/`); we do not run their codec builds (they need Docker and emscripten). `build.env`:

| Variable | Value | Why |
| --- | --- | --- |
| `HUSKY` | `0` | Skips installing git hooks (their `prepare` script). |
| `DEPLOY_PRIME_URL` | `https://fnx.tools` | The upstream's own setting for the site address (it is read for the social-image address; without it the page points at `https://squoosh.app`). |

`build.notices` ships the upstream `LICENSE`. The output also holds Netlify files (`_headers`, `_redirects`); no server here reads them.

## Headers and routing (`serve`)

- `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp`, the same values as the upstream's own `serve.json` and `_headers`; the codecs use threads (SharedArrayBuffer).
- `spa: true`: the app moves to the address `/squoosh/editor` once an image is opened; a reload there must open the app (the upstream's Netlify setup does the same).

## Changes we make

The upstream builds for the site root and puts a root-absolute `/` in every address. Two patches:

1. `patches/001-sub-path-urls.patch`: base path `/squoosh/` (the upstream has no setting for it).
   - `lib/entry-data-plugin.js`: `fileNameToURL` turns `static/` into `/squoosh/` instead of `/`; every script, worker, codec, image and the service worker file address comes from it.
   - `src/static-build/pages/index/index.tsx`: manifest link, the "reload" link in the page, and the canonical link now under `/squoosh/`.
   - `src/static-build/index.tsx`: the manifest `start_url` and the share-target `action`.
   - `src/client/initial-app/App/index.tsx`: the editor route `/squoosh/editor` and the address restored after a shared image.
   - `src/sw/index.ts`, `to-cache.ts`, `util.ts`: the service worker's own addresses (editor redirect, start page, share target, demo-image cache, cache cleanup). The worker is registered from `/squoosh/serviceworker.js`, so its scope is `/squoosh/` with no change to the registration code.
2. `patches/002-remove-google-analytics.patch`: the Google Analytics block in `src/client/initial-app/index.tsx` (property `UA-128752250-1`, loading `google-analytics.com/analytics.js`) is replaced by an empty `window.ga` function, so the upstream's other `ga(...)` event calls do nothing and nothing is sent. No cookie banner exists in the upstream.

Nothing else is changed: credits, GitHub links, the About/privacy link (it points to the upstream README) stay.

## Outside addresses

None contacted. The scan lists `github.com` (credit and privacy links the visitor can click), `www.w3.org` (XML namespaces) and `fnx.tools` (our own address in the social-image tag).

## Notes

- Output about the size of the committed codecs; the first build downloads npm packages only.
- `npm ci` prints many audit warnings from old build-time dependencies; they do not ship.

Icon: from `c/icon-large-cb438cac.png` (resized to 128 px), © the authors, under the tool's license (Apache-2.0).
