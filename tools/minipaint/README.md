# miniPaint

Edit photos in the browser: crop, layers, filters and text. It has an Arabic translation built in by the author.

- Upstream: https://github.com/viliusle/miniPaint (MIT, by Vilius Lekavicius)
- Kind: source, as a ready copy. The upstream commits its built bundle, so we take the exact commit of tag `v4.14.3` and deploy `index.html`, `dist/`, `images/`, `src/js/libs/gifjs/` (the worker for GIF export, loaded by relative path) and the license file. No build commands run.
- Outside addresses: Pixabay image search and the Google Fonts list in the text tool stay as the author built them. They are contacted only when the visitor uses those features (see `outside` in `tool.json`).
- Changes we make: none.

Icon: from `images/favicon.png` (resized to 128 px), © the authors, under the tool's license (MIT).
