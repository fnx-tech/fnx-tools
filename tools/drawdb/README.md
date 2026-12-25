# drawDB

Draw database tables and the links between them, then export the SQL. Diagrams are kept in the visitor's browser; no account.

- Upstream: https://github.com/drawdb-io/drawdb (AGPL-3.0, by the drawDB authors)
- Kind: source. Tag `v1.8.2`, built at the commit the tag points to, `e4e696f2d2b1a17ac99ad1d062927582ff994a3c` (the tag itself is an annotated tag object, `8d38b588...`).
- Node 20 (`build.node`), `NODE_OPTIONS=--max-old-space-size=4096`, `HUSKY=0`. Output folder: `dist`.

## How it is built

1. `npm ci`
2. `npm install --no-save bootstrap-icons@1.11.1 @fortawesome/fontawesome-free@6.5.2`: the two icon fonts the upstream's `index.html` loads from CDNs, at the same versions. `--no-save` leaves `package.json` and the lock file alone.
3. `npx vite build --base=/drawdb/`: the upstream's `npm run build` is plain `vite build`; we only add the base path.

`serve.spa: true`: the app routes in the browser (`/drawdb/editor`, `/drawdb/templates`), so any path that is not a file gets `index.html`.

## Changes we make

- `001-base-path.patch`: makes the app work under `/drawdb/`. `<BrowserRouter>` gets `basename={import.meta.env.BASE_URL}` (Vite sets it from `--base`); the places that build a root address by hand now start from `import.meta.env.BASE_URL`: `window.open` for templates (`src/pages/Templates.jsx`, `Modal.jsx`), "new window" and "report a bug" and the "saved as copy" link (`ControlPanel.jsx`), and the share link (`Share.jsx`). `navigate()` and `<Link>` calls need no change; the router adds the basename. `index.html` references (`/favicon.ico`, `/config.js`) are rewritten by Vite.
- `002-no-analytics.patch`: removes Vercel Analytics (`<Analytics />` and its import in `src/main.jsx`).
- `003-icons-from-npm.patch`: removes the two CDN stylesheet links from `index.html` (jsDelivr and cdnjs) and imports the same fonts from the npm packages in `src/main.jsx`, so Vite ships them in our copy.

We keep the authors' work: the landing page with its GitHub star counter and tweets, the links, and the paid-plan link (`/checkout?tier=solo_pro`), which is the authors' own promotion.

## Language

The interface has Arabic with right-to-left layout, chosen in the app's language setting. We add or change no translations.

## Share and bug report

Share and bug report talk to the authors' backend, which defaults to `localhost:5000` (`VITE_BACKEND_URL`). It is not running for us, so these two fail harmlessly (an error message in the app). Left as is.

## Outside addresses

Listed in `tool.json` under `outside`:

- Landing page only: `api.github-star-counter.workers.dev` (star count) and `react-tweet.vercel.app` (tweets).
- `cdn.jsdelivr.net`: the Monaco code editor (DBML panel, SQL import, migration view) loads from it when one of those panels first opens. Not on page load. Making it local needs a code change (bundling `monaco-editor` and its workers), which we have not done.
- `cdnjs.cloudflare.com`: pdfobject, only on PDF export.

The other hosts the scan finds are links, license and error-message text, and XML namespaces, not requests.

Icon: from `favicon.ico` (a PNG file; public/favicon.ico in the source tree), © the authors, under the tool's license (AGPL-3.0).
