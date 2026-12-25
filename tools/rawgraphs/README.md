# RAWGraphs

Paste or upload a table and get a chart ready for a paper or a slide.

- Upstream: https://github.com/rawgraphs/rawgraphs-app (Apache-2.0, by the RAWGraphs team / DensityDesign)
- Kind: source. Built from tag v2.1.0 at one exact commit (`48c3b2ee9ff4`, the commit the tag points to; v2.1.0 has no GitHub Release, the last Release is v2.0.1).
- Build: `npm ci`, then `npx vite build --base=/rawgraphs/` (the upstream's `npm run build` is plain `vite build`; we only add the base path, so lazy chunks, the web worker and assets load under `/rawgraphs/`). Output folder: `build`. Sample datasets use relative paths and ship in the output.
- Changes we make:
  - `001-no-analytics.patch`: removes the Google Analytics block from `index.html` (`gtag.js` from googletagmanager.com, id UA-5816319-7, and the inline gtag setup). The chart events in `src/gaEvents.js` only fire when `window.gtag` exists, so they do nothing now; left as is.
  - `002-no-cookie-banner.patch`: removes the cookie banner (`react-cookie-consent` in `src/App.js`), which only announced Google Analytics. Credits, footer, GitHub and sponsor links stay.
- Outside addresses: nothing is contacted on load. The "Load from URL" and SPARQL loaders contact the address the visitor types, only when used; the SPARQL loader is pre-filled with `query.wikidata.org`, listed in `outside`. The other hosts the scan finds are links, XML namespaces and sample-data source credits, not requests.

Icon: from `logo512.png` (resized to 128 px), © the authors, under the tool's license (Apache-2.0).
