# Display Test

Screen tests that run in the browser: dead pixels, colours, brightness, contrast, gamma, uniformity, viewing angle, text clarity and motion blur.

- Upstream: https://github.com/BryantWelch/display-test.app (MIT, by Bryant Welch)
- Kind: source. Built from branch `main` at one exact commit (`c65d99e0e0ef`, 2026-08-08). The upstream has no recent release (the v1.0.0 tag is old), so the version is the commit date and the first 7 characters of the commit.
- Language: English only. The upstream has no Arabic; we do not add translations inside a tool.
- Build: `npm ci`, then `npx react-scripts build` (Create React App). The upstream's own script is `set NODE_OPTIONS=--openssl-legacy-provider && react-scripts build`, which only works in Windows `cmd`; we set the same variable in `build.env` instead. Other env: `PUBLIC_URL=/display-test` (CRA's own base-path setting), `GENERATE_SOURCEMAP=false`, `CI=false` (warnings do not fail the build). Output folder: `build`. Served as a single-page app (`serve.spa`), so deep links such as `/display-test/test/dead-pixel` open `index.html`.
- Test pattern images: `public/patterns/*/` (6 resolutions, 80 PNG files each) and their `index.json` lists are committed upstream and complete, so `scripts/generate-pattern-index.js` is not run (it also needs `src/assets/patterns`, which the repository does not contain).
- Changes we make:
  - `001-no-adsense-script.patch`: removes the Google AdSense script (`adsbygoogle.js`, publisher `ca-pub-1728229586138721`) and the `google-site-verification` meta tag from `public/index.html`.
  - `002-no-adsense-slots.patch`: the `AdSlot` component renders nothing, so no ad slot is shown or loaded on any page.
  - `003-support-link-instead-of-affiliate-products.patch`: the Amazon affiliate block (`AffiliateProducts`, data in `src/data/affiliateProducts.js`) now shows a plain "Support the author" box with a link to the author's own Ko-fi page (https://ko-fi.com/V7V01A0SJC, the one already in their footer and README). The product list and the "As an Amazon Associate" line are gone.
  - `004-no-affiliate-menus.patch`: removes the two navbar menus "Calibration Discs" and "Calibration Hardware", whose items were all Amazon affiliate links (amzn.to). The "Calibration Software" menu has no affiliate links and stays.
  - `005-sub-path.patch`: the router gets `basename={process.env.PUBLIC_URL}` in `src/index.js`, and the two pattern fetches in `src/pages/tests/TestPatternsTest.js` (the `index.json` list and the image path) are prefixed with `process.env.PUBLIC_URL`. CRA has no setting for these.
  - `006-no-domain-files.patch`: removes `public/CNAME`, `public/ads.txt`, `public/sitemap.xml` (they claim the upstream's domain and its ad account) and the `Sitemap:` line of `public/robots.txt`.
- Kept as is: credits, GitHub links, the Ko-fi button, the privacy page, the About page, the resource and community links.
- Outside addresses: on load, only the footer Ko-fi button image (`storage.ko-fi.com`). The text clarity test loads Google Fonts (`fonts.googleapis.com`) when it is opened. Both are in `outside`. Every other host the scan finds is a link, an XML/schema namespace or a code comment, not a request. The scan's root path `/` in `404.html` is the upstream's Netlify error page (not used: our server sends unknown paths to `index.html`), and `/index.json` is part of a string the code joins with `PUBLIC_URL`.
- Not changed: the page texts still mention advertising and the Amazon programme (privacy page, About page), and the page `canonical` and structured-data addresses still point to `https://display-test.app`; they are text and metadata, not requests.

Icon: from `public/logo512.png` (source tree, resized to 128 px), © the authors, under the tool's license (MIT).
