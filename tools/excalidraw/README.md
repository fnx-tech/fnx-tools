# Excalidraw

A whiteboard for sketching diagrams and ideas in a hand-drawn style.

- Upstream: https://github.com/excalidraw/excalidraw (MIT, by the Excalidraw team)
- Kind: source. Built from tag v0.18.1 at one exact commit (`a2ec2889babf`; the tag is a plain tag, so it points straight at the commit).
- Build (Node 22; the upstream's Dockerfile uses 24 but 22 builds it): `npx yarn@1.22.22 install --frozen-lockfile`, then `npx yarn@1.22.22 build:app:docker --base=/excalidraw/`. `build:app:docker` is the upstream's own self-hosting build (it sets `VITE_APP_DISABLE_SENTRY=true`; plain `build` turns tracking on). `--base` is Vite's own base-path setting, so scripts, styles, chunks and the service worker (scope `/excalidraw/`) load under `/excalidraw/`. Output folder: `excalidraw-app/build`. `HUSKY=0` keeps the git hooks quiet.
- Build environment (overrides the upstream's `.env.production`): `VITE_APP_FIREBASE_CONFIG={}` (their Firebase project is not ours to use) and `VITE_APP_WS_SERVER_URL=off` (live collaboration is turned off, see below). `VITE_APP_ENABLE_TRACKING` stays `false`.
- Languages: the interface follows the browser language. Arabic (ar-SA, right to left) is built in and about 86% translated upstream; untranslated texts show in English.
- Changes we make:
  - `001-sub-path-manifest.patch`: the install manifest (`vite.config.mts`) pointed at the domain root: start page, file handler, share target and screenshots now point into `/excalidraw/`.
  - `002-own-fonts.patch`: the upstream loads its fonts from its own CDN (excalidraw.nyc3.cdn.digitaloceanspaces.com) and falls back to the domain root. Now the font preloads point at our copy under `/excalidraw/fonts/`, the font lookup uses the domain root (the build already puts the font files at `/excalidraw/fonts/...`), and the four interface font files (Assistant) are bundled too (upstream only had them on its CDN). Nothing outside loads on page load.
  - `003-no-analytics.patch`: removes the Simple Analytics script from `index.html`.
  - `004-no-google-fonts-hints.patch`: removes the two `preconnect` hints to Google Fonts from `index.html`; nothing uses Google Fonts.
  - `005-no-live-collaboration.patch`: live collaboration (rooms, `oss-collab.excalidraw.com`, Firebase) is tied to their own domains and cannot work from ours. The upstream has no switch except `isCollabDisabled = isRunningInIframe()`; it is now `true`, which hides the Live collaboration buttons and never loads the collaboration code.
  - `006-no-share-link-export.patch`: creating a share link posts to `json.excalidraw.com` and then uploads images to their Firebase; that server answers only to `excalidraw.com`, so it cannot work from our site. This hides the "Shareable link" card in the export dialog. Opening an existing share link made on excalidraw.com still works (see below).
  - `007-keep-sub-path-in-address.patch`: after loading a scene from the address, the app reset the address to the bare domain (`https://fnx.tools/`); it now keeps `/excalidraw/`.
  - `008-no-sitemap.patch`: drops the sitemap plugin (it wrote a sitemap for excalidraw.com and linked it from the page at the domain root).
  - `009-no-ai.patch`: turns AI off with Excalidraw's own `aiEnabled={false}` and stops rendering the app's AI components and text-to-diagram trigger. Their AI server answers only excalidraw.com, so Text to diagram and Wireframe to code could not work here (our rule: turn off what does not work). Mermaid to Excalidraw stays in More tools, in Excalidraw's built-in Mermaid-only dialog.
- Kept on purpose: the Excalidraw+ links and buttons, credits, help and social links, the Excalidraw+ export option.
- Their services, and what happens on our site:
  - Nothing is contacted on page load. The fonts are our own; the service worker caches the app.
  - Shape libraries: kept. "Browse libraries" opens libraries.excalidraw.com in a new tab and the chosen library is fetched back (both accept other sites). "Publish library" posts to their cloud function (accepts other sites).
  - Share links: creating is turned off (above). Opening `#json=` links fetches the scene from json.excalidraw.com (open to all sites); images in such links come from their public storage (`firebasestorage.googleapis.com`) and will not load, because the Firebase config is blank.
  - Text-to-diagram and wireframe-to-code (AI): turned off (patch 009); their server (`oss-ai.excalidraw.com`) answers only to `excalidraw.com`.
  - Embeds (YouTube, Vimeo, Figma and so on): contacted only when the visitor pastes such a link onto the board.
  - Error reporting (Sentry) is off in this build; `docs.sentry.io` in the files is only a text.
- Other hosts the scan finds (github.com, w3.org, wikipedia, mermaid.js.org, opensource.org, example.com, discord.gg, bit.ly and so on) are links, XML namespaces and comments, not requests. `/index.js` in `pica` and `image-blob-reduce` is a module name inside the bundled library, not a path. `esm.sh` is the upstream's backup source for fonts, tried only if our own font file fails. `excalidraw.com` in `index.html` is the page's social-card and canonical tags.
- Not changed, for the reviewer: the install manifest's `share_target` (`/excalidraw/web-share-target`) is declared but the build has no handler for it, same as upstream's plain build, so sharing a file into the installed app is untested.

Icon: from `favicon.svg`, © the authors, under the tool's license (MIT).
