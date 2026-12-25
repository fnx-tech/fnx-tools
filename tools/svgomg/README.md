# SVGOMG

Make SVG files smaller for websites (a web interface for SVGO).

- Upstream: https://github.com/jakearchibald/svgomg (MIT, by Jake Archibald)
- Kind: source, a ready copy. We deploy the upstream's own built site from its `gh-pages` branch (version 1.17.0, SVGO 4) at one exact commit. It is already made for a sub-path (relative paths), so nothing is built here.
- Changes we make:
  - `001-no-analytics.patch`: removes Google Analytics from `index.html` (the script that loads `google-analytics.com/analytics.js` and the `ga` calls).

Icon: from `imgs/icon.png` (resized to 128 px), © the authors, under the tool's license (MIT).
