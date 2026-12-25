# LiveCodes

A code playground that runs in the browser, for 90+ languages.

- Upstream: https://github.com/live-codes/livecodes (MIT)
- Kind: hosted. We deploy the official `livecodes-<version>.zip` release unchanged.
- Runs code in the authors' public sandbox (live-codes.github.io) and loads language engines from public code CDNs, as the authors built it. On localhost or 127.0.0.1 it looks for a sandbox on this computer instead, and its public sandbox (https) cannot load files from a local http address, so it can only be checked on an https deploy.
- Changes we make: none.
- Checked 2026-10-17 on fnx.localhost (nginx and Apache): index.html and app.html load, the sandbox frame opens at live-codes.github.io, but the sandbox (https) cannot load our files from http://fnx.localhost (the browser blocks it), so it stays on "Loading LiveCodes". This only happens in local tests; on https://fnx.tools it should load. Final check after the first https deploy. We send `Access-Control-Allow-Origin: *` on its files, as the authors' own hosting does (their netlify.toml).
- Root links to /docs/ (menu) and / (logo) point outside /livecodes/; left as built.
- Still to check on https: sharing (goes through dpaste.com, links last 365 days), GitHub login and export, broadcast; list every outside address in tool.json `outside`.

Icon: from `livecodes/assets/images/android-chrome-192x192.png` (resized to 128 px), © the authors, under the tool's license (MIT).
