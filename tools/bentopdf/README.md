# BentoPDF

Merge, split, compress, convert, sign, OCR and edit PDF files. Every tool runs in the visitor's browser (WebAssembly); files are never uploaded.

- Upstream: https://github.com/alam00000/bentopdf (AGPL-3.0-only, by Abdullah Alam / the BentoPDF authors)
- Kind: source. One exact commit, `f96cd4e5166f3d51393dfe9f3c440b5bb77802f1` (tag `v2.8.8`; the tag points at it through an annotated tag object). Replaces Stirling PDF, which needed a server.
- The upstream's ready release (`dist-<version>.zip`) expects the site root and uses CDN copies of its engines, so we build from source instead (below).
- Node: the upstream builds with Node 20 (`build.node: "20"`). The builder warns on Node 22; the build works on 22.

## How it is built

`build.commands`, run inside the checkout:

1. `npm ci`. The `xlsx` dependency is fetched from `cdn.sheetjs.com` at this point. That is a build-time download, not an address the tool contacts when it runs.
2. `bash scripts/prepare-airgap.sh --skip-docker ...`: the upstream's own air-gap script. It downloads (npm packages, jsDelivr, font hosts) the PDF engines and OCR files into `airgap/`. We use only its download part: `--skip-docker` stops it before it builds a Docker image. Needs `bash`, `curl`, `tar` (Git Bash on Windows).
3. `npx vite build`, then `node scripts/generate-i18n-pages.mjs` and `node scripts/generate-sitemap.mjs`: the steps of the upstream's `npm run build` that produce the site and its per-language pages. We do not call `npm run build` because its script uses `NODE_OPTIONS='...' node ...`, which the builder's `cmd.exe` on Windows cannot run. Left out: `tsc` (type check), `generate-security-headers.mjs` (writes a CSP file for their own nginx, not part of the site), `seo-audit.mjs` (a report), and the docs build (their marketing docs site; simple mode has no docs pages).
4. One `bash -c` step: deletes the `.br` and `.gz` copies Vite makes next to each file (our servers do not use them; the two LibreOffice `.gz` files stay, because the app unpacks those itself) and unpacks the engines from `airgap/` into `dist/wasm/`, laid out exactly as the upstream's `setup.sh` does: `wasm/pymupdf`, `wasm/gs`, `wasm/cpdf`, `wasm/ocr/{worker.min.js,core,lang-data,fonts}`.

`build.exclude` drops `wasm/pymupdf/build_scripts` (the PyMuPDF package's own build files, not used at run time). `build.notices` ships the upstream `LICENSE`.

## Settings (`build.env`)

| Variable | Value | Why |
| --- | --- | --- |
| `BASE_URL` | `/bentopdf/` | The upstream's own sub-path setting (README "Subdirectory Hosting"); leading and trailing slash. |
| `SIMPLE_MODE` | `true` | The upstream's self-hosting mode: the tools only, no marketing pages. |
| `DISABLE_GITHUB_STARS` | `true` | The upstream's option; stops the page asking `api.github.com` for the star count. The GitHub link and star button stay. |
| `SITE_URL` | `https://fnx.tools/bentopdf/` | Canonical and sitemap address (the default points at bentopdf.com). |
| `NODE_OPTIONS` | `--max-old-space-size=3072` | The memory the upstream asks for (2640 language pages are generated). |
| `HUSKY` | `0` | Skips installing git hooks in the build checkout (same as their Dockerfile). |
| `VITE_WASM_PYMUPDF_URL` | `/bentopdf/wasm/pymupdf/` | PyMuPDF engine from our copy. |
| `VITE_WASM_GS_URL` | `/bentopdf/wasm/gs/` | Ghostscript engine from our copy. |
| `VITE_WASM_CPDF_URL` | `/bentopdf/wasm/cpdf/` | CoherentPDF engine from our copy. |
| `VITE_TESSERACT_WORKER_URL` | `/bentopdf/wasm/ocr/worker.min.js` | OCR worker from our copy. |
| `VITE_TESSERACT_CORE_URL` | `/bentopdf/wasm/ocr/core` | OCR core from our copy. |
| `VITE_TESSERACT_LANG_URL` | `/bentopdf/wasm/ocr/lang-data` | OCR language data from our copy. |
| `VITE_TESSERACT_AVAILABLE_LANGUAGES` | `eng,ara` | Offers only the OCR languages we ship (the upstream sets it the same way in its air-gap build). |
| `VITE_OCR_FONT_BASE_URL` | `/bentopdf/wasm/ocr/fonts` | OCR text-layer fonts from our copy. |

These are root-relative paths, not full addresses. The upstream's script only accepts `http(s)://` for its own base-URL option, but the app reads these variables as plain strings, so a relative path works and the tool does not depend on the domain.

## Served from our own copy, not a CDN

PyMuPDF, Ghostscript, CoherentPDF, the OCR worker, core, language data and OCR fonts are all under `/bentopdf/wasm/` (about 123 MB). LibreOffice (Word/Excel/PowerPoint conversion) and the PDF editor engine were already part of the upstream build. Without these variables the app loads the engines from `cdn.jsdelivr.net` and the OCR fonts from `rawcdn.githack.com`.

## OCR and Arabic

- The upstream air-gap way chooses OCR languages with `--ocr-languages` (Tesseract codes; `--list-ocr-languages` prints all supported ones, about 100). We ship `eng` and `ara` (Arabic) with their fonts (Noto Sans, Noto Naskh Arabic). To add a language, add its code to `--ocr-languages` and to `VITE_TESSERACT_AVAILABLE_LANGUAGES`; each adds its data file (a few MB to tens of MB) and sometimes a font.
- The interface has Arabic with right-to-left layout (`/bentopdf/ar/...`), chosen by the visitor's language setting. We add or change no translations.

## Headers (`serve.headers`)

`Cross-Origin-Opener-Policy: same-origin`, `Cross-Origin-Embedder-Policy: require-corp`, `Cross-Origin-Resource-Policy: cross-origin`. LibreOffice's WebAssembly needs SharedArrayBuffer, which needs the first two. These are the values in the upstream's self-hosting docs (`docs/self-hosting/apache.md`, `docs/getting-started.md`). Their shipped `nginx.conf` uses `credentialless` instead of `require-corp` for the embedder policy; we use `require-corp`, which also works in Safari. We do not ship their Content-Security-Policy file.

## Outside addresses

Listed in `tool.json` under `outside`: the digital-signature timestamp servers (only when a visitor signs a PDF) and `cdn.jsdelivr.net` for fallback fonts in the PDF editor (only when it needs one). When signing, the app may also fetch certificate-chain files from the certificate issuers' hosts; the upstream offers an optional CORS proxy (`VITE_CORS_PROXY_URL`) for that, which we do not set. Many other addresses are in the files only as licence, schema or documentation links.

## Changes we make

One patch, `patches/001-sub-path-links.patch`, three small base-path fixes the upstream's `BASE_URL` does not cover:

- `site.webmanifest`: `start_url` and the three icon paths were root paths (`/`, `/images/...`); now relative to the manifest, so installing the tool as an app opens `/bentopdf/`.
- `simple-index.html` and `src/pages/pdf-multi-tool.html`: the "BentoPDF" name in the top bar linked to `/` (the root of fnx.tools); now `{{baseUrl}}`, the tool's own home.

Nothing else is changed: credits, links, the GitHub, Discord and sponsor links, and the promotion of the paid licence stay.

## Notes

- Output about 330 MB (4,000 files): per-language pages for 21 languages, LibreOffice (75 MB) and the engines (123 MB).
- The build downloads about 120 MB at build time (npm, jsDelivr, the font hosts) and takes about 30 minutes the first time.
- Root paths the scan lists inside `libreoffice-wasm/soffice.js` (`/instdir/...`) are paths in LibreOffice's in-memory file system, not network addresses. `/dist/browser.worker.global.js` in the LibreOffice loader and the `/tesseract-core-*.wasm.js` names in the OCR worker are unused defaults; the app passes explicit paths.

Icon: from `images/favicon.svg`, © the authors, under the tool's license (AGPL-3.0-only).
