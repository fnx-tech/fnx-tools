# AudioMass

Record, cut and convert audio in the browser: a full waveform editor with effects, multitrack mixing and MP3, FLAC and WAV export. Everything runs in the visitor's browser; no audio is uploaded.

- Upstream: https://github.com/pkalogiros/AudioMass (MIT, by Panagiotis Kalogiros)
- Kind: source, a ready copy with no build. We deploy the `src/` folder of one exact commit of the `production` branch (the upstream has no tags or releases). Version = commit date and first 7 characters of the commit, `2026-08-20-21f5ee1`.
- Not deployed: `audiomass-server.go` and `audiomass-server.py`, the authors' small local dev servers.
- Bundled libraries keep their own licenses. The upstream `LICENSE` and `THIRD_PARTY_NOTICES.md` sit outside `src/`; `build.notices` copies both into the deployed folder so they ship with it: WaveSurfer.js and its regions plugin (BSD-3-Clause), lamejs (LGPL), libFLAC (Xiph/BSD), RNNoise (BSD-3-Clause), lz4-wasm (BSD-2-Clause). The `license` field in `tool.json` is the MIT of AudioMass's own code.
- Outside addresses: only `audiomass.co`, for the apple-touch-icon, fetched when a visitor adds the tool to an iPhone home screen.
- Changes we make: one patch, `patches/001-relative-paths.patch`: the About and offline-copy menu items (`ui.js`) and the About page's images (`about.html`) used root paths (`/about.html`, `/about/...`), which do not resolve under `/audiomass/`. They are now relative. Nothing else changes: credits, links and the apple-touch-icon stay as they are.

Icon: from `icon.png`, © the authors, under the tool's license (MIT).
