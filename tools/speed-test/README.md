# Internet speed test

Measures the visitor's line twice, one test after the other: to the nearest server, and to a server in Germany. The gap between the two is the point of the tool. After that, the visitor can test the line to one more country at a time.

- Kind: ours. The code is in this repository, in `app/` (React, TypeScript, Vite, Fenix UI). License: AGPL-3.0-only.
- Languages: English and Arabic.
- Nothing the visitor does is stored on our side; the only thing kept is the last country chosen under "Test another location" and the Nearby only switch, on the visitor's own device (local storage, key `speed-test.choices`).

## Pages

One page, no menu, at `/speed-test/`, top to bottom:

Numbers lead and each label is said once. The page is one column, at most 768 px wide, centred on a wide screen; one card holds the test from start to finish.

1. Before the first run, the card is one large round "Start test" button in the middle (176 px on a phone, 208 px from 640 px wide), with no choice to make first: it runs the nearby test, then the test against Germany. Right under it the notice: "Uses data. M-Lab publishes the abroad result with your IP address, and this cannot be undone. Pressing Start test means you agree." and "Privacy policies:" with the two links, named M-Lab and Cloudflare. Under that the quiet switch "Nearby only" (kept on the device): the run is then the nearby test alone.
2. While a test runs: at the top, the strip of headline numbers, one row per server (Nearby, Germany, then each added country) under one row of labels, Download, Upload and Delay, each with its unit. Each row starts with the server's name and place (or its state: Waiting, Running, Stopped, Failed, Skipped) and its own small figure: jitter (nearby) or data sent again (abroad). The figure being measured is in the brand colour. Under the strip the dial: an arc that fills to the live speed, marked 0, 1, 5, 10, 50, 100, 500 and 1000 Mbps the same angle apart, with the live number (48 px) in its middle, the figure's name above it and the unit under it; the server's name and place under the dial. A delay step shows its number in ms with the arc empty. The dial reads clockwise in Arabic too and its numbers stay left to right; it is hidden from screen readers, which hear the step ("Germany: upload") and each figure once its step ends. With reduced motion the arc jumps. Then the progress bar of the run and Stop.
3. After the run the strip stays as the result, with a small graph of the run under each download and upload number on one scale for all servers. The download is the largest number (30 px on a phone, 36 px on a desktop), upload and delay next (22 to 24 px). A missing figure is a dash, read out as Measuring, Waiting, Stopped, Did not finish or Not measured. A failed test's message sits under the strip, titled with its server.
4. Under the results, once the default run has ended (not with Nearby only): "Test another location", a country select (Germany first; the last choice kept on the device) and a "Test" button. It runs the test abroad alone against that country and adds it as one more row with its own numbers and its share of the nearby download ("73% of nearby"); a country already shown is measured again and its row replaced. The select and the button are locked while any test runs. Then "Test again" (the default run anew; added countries are cleared) with the Nearby only switch.
5. Result card (after the default run): the Germany download as a share of the nearby one ("Speed abroad vs nearby", 36 px) with a Good, Fair or Poor badge; the extra delay abroad ("+48 ms", or "None"); the four uses (video call, HD video, 4K video, online games; two across on a phone) each with Fine, May struggle or Not enough, under "On the abroad test" (or "On the nearby test"); Copy result, which copies every result, added countries last. Added countries never change this card. When there is no comparison: "No comparison: both tests must finish."
6. About this test (folded): how each number is measured, what each number means, why the two differ (and why the uses are judged on the abroad test), who receives what (the data used, Cloudflare, M-Lab) with the privacy links, credits with links to the two libraries.

Languages are English and Arabic; country names come from the browser's own region names in the page language (the code itself where the browser has none).

## Where it comes from

Our own app. The measuring is done by two libraries, pinned to exact versions in `app/package.json`:

1. `@cloudflare/speedtest` 1.17.0, MIT, https://github.com/cloudflare/speedtest: the nearby test.
2. `@m-lab/ndt7` 0.1.5, Apache-2.0, https://github.com/m-lab/ndt7-js: the test abroad.

Both are credited, with links, in "About this test" on the page.

## How it is built

The build needs a `fenix_ui` checkout beside fnx-tools (`../fenix_ui` from the repository root), built there with `npm run build`; the app links it as `"@fenix/ui": "file:../../../../fenix_ui"`.

`build.dir` is `app`; `build.commands`: `npm ci`, then `npm run build` (typecheck, then `vite build`); `build.out` is `dist`. Vite's `base` is `/speed-test/`, so every address is under `/speed-test/`.

Inside `app/`: `npm run check` runs typecheck, lint (Biome with Fenix UI's config) and tests (Vitest).

Measuring libraries, pinned to exact versions in `app/package.json`:

1. `@cloudflare/speedtest` 1.17.0 (MIT): the nearby test.
2. `@m-lab/ndt7` 0.1.5 (Apache-2.0): the test abroad.

## Fenix UI check exemptions

None.

## Changes we make

None: this is our own code, with no patches.

## Headers and routing (`serve`)

- No extra headers.
- One page, so no `spa`.

## Outside addresses

Nothing is contacted before Start. After Start:

1. `speed.cloudflare.com`: the nearby test's download and upload requests, and `/cdn-cgi/trace`, which says which Cloudflare data centre answers (shown as the place). The library's result reporting to Cloudflare is switched off (`logAimApiUrl: null`), so nothing beyond the test traffic and the trace request goes there.
2. `locate.measurementlab.net`: asks M-Lab for a test server in Germany, or in the country chosen under "Test another location" (`strict=true`, so never a server from another country); once per far test. Not contacted when the abroad test is skipped.
3. `*.measurement-lab.org`: the M-Lab test server found for that country, reached over a secure WebSocket. M-Lab publishes each result with the visitor's IP address, for research; this cannot be undone. Not contacted when the abroad test is skipped.

The scan of the built files also lists addresses that are only in the text (the libraries' repository links on the page, privacy-policy links, error-message addresses in React and the like); those are links the visitor clicks, not requests.

## What the visitor is told before Start

The test card always shows, before the first run, one short notice beside Start test:

1. The test uses data.
2. M-Lab publishes the abroad result with the visitor's IP address, and this cannot be undone.
3. Pressing Start test means agreeing to this; links to M-Lab's and Cloudflare's privacy policies.

"About this test", under "Who receives what", gives the full facts with the same two links: the data used (up to several hundred megabytes on a fast line, which costs data on a mobile plan), that the nearby test runs against Cloudflare's servers, which see the visitor's IP address like any site, and that M-Lab publishes the abroad result with the IP address, for research.

The "Nearby only" switch runs the nearby test only: nothing goes to M-Lab and there is no comparison.

## What the page needs from the browser

1. Web Workers and WebSocket for the test abroad (M-Lab's library measures in workers); without them the page says "This browser cannot run this test." under the strip, titled with the country.
2. `fetch` and dynamic `import()` for the nearby test; a browser that cannot load the library gives the same message under "Nearby".
3. `Intl.DisplayNames` for country names; where it is missing the country code is shown.
4. Local storage for the last choices; where it is blocked the defaults (Germany in the select, abroad test on) are used each time.
5. A connection that lets the browser reach the three outside addresses; a browser extension, a firewall or the provider blocking them gives "Could not reach" messages under the board.

## Opening download size

About 361 KB gzipped for the page, its script and its styles before Start, as the build reports it (`npm run build`); fonts are not counted and this is not a browser measurement. The two measuring libraries are loaded only after Start, about 13 KB gzipped together.

## How each number is measured

1. Nearby (Cloudflare library, to the nearest Cloudflare data centre): download and upload in Mbps from its summary, delay in ms, delay variation (jitter) in ms. The graph shows its bandwidth points over time.
2. Abroad (M-Lab NDT7, to an M-Lab server in Germany, or in the country chosen under "Test another location"): download and upload in Mbps as the client's mean speed, about 10 seconds each way, one after the other. Delay is the server's smallest round-trip reading (`MinRTT`). Data sent again is the share of bytes the server had to send twice (`BytesRetrans` over `BytesSent`) during the download; it is the closest figure to loss that M-Lab reports.
3. The tests never run together, since they would share the line. Nearby runs first, then Germany; a country added afterwards runs alone and only when no test runs.
4. Limits: the nearby test ends after 90 seconds, the abroad test after 45. A test that reaches its limit with download, upload and delay measured counts as finished and what is missing stays "Not measured"; otherwise it ends as "took too long" and the numbers reached are kept.
5. Stop ends the run at once and closes every connection; the test's row reads "Stopped" and its unfinished numbers are dashes read out as "Stopped".
6. Place: for nearby, the data centre's city from a built-in list of codes (the code itself where it is not in the list) and its country; for abroad, the city and country M-Lab reports for the server. The city stays as the service gives it; the country is named in the page language.

## Countries for the test abroad

Germany is the default run's country. "Test another location" offers fifteen, Germany first: Germany, Netherlands, France, United Kingdom, Italy, Sweden, Spain, United States, Canada, Brazil, India, Singapore, Japan, Australia, South Africa. Each answered M-Lab's server finder with a server. Turkey, the United Arab Emirates and Jordan are not offered: the finder has no server there (checked 2026-12-21).

## Thresholds

Shown in the result card.

1. Grade, from the Germany download as a share of the nearby download (added countries show their share without a grade): 70% or more Good, 40% to under 70% Fair, under 40% Poor.
2. Video call: fine at 3 Mbps down and 3 up with delay under 150 ms; may struggle at 1.5 and 1.5 with delay under 300 ms; else not enough.
3. HD video: fine at 8 Mbps down; may struggle at 5. 4K video: fine at 25; may struggle at 15.
4. Online games: fine with delay under 80 ms and data sent again under 1%; may struggle with delay under 150 ms and under 3%. When only the nearby test ran, on delay alone: fine under 80 ms, may struggle under 150 ms.
5. The uses are judged on the abroad test, because that is what most websites use; where it did not run, on the nearby test, and the page says so. A figure that was not measured is never counted as a pass.

## Left out on purpose

1. History of past results: nothing is kept between visits.
2. The visitor's provider name and IP address on the page.
3. Our own test servers.
4. Packet loss on the nearby test: the Cloudflare library measures it only with a relay server of our own, which we do not have.

## Not checked yet

As of 2026-12-21:

1. Nothing has been verified on a real phone.
2. Nothing has been verified on a fast line (the data use and the graph at several hundred Mbps).
3. Our own privacy page does not exist yet; M-Lab's rules ask for one. Until it does, and until the owner's browser check (steps 3 and 4 of "A tool is done when" in the root `README.md`) is done, `tool.json` keeps `"deploy": false`.

## Version and About dialog

The version in the footer and the About dialog is read at build time (`app/src/app/about/readBuildInfo.ts`, run by `app/vite.config.ts`): the number is `version` in `tool.json`, and the short hash and date are those of the last git commit that touched this folder. Without git or a commit, the dialog shows the version alone. `app/package.json`'s own version is not used. The Legal page lists the source code, the licence, and the M-Lab and Cloudflare privacy policies.

## Build and check

1. Build from the repository root: `npm run build:one -- speed-test`. It needs a `fenix_ui` checkout beside fnx-tools, built there.
2. Inside `app/`: `npm run typecheck`, `npm run lint` and `npm run test`; `npm run check` runs all three.
3. Built files must be world-readable for the Docker nginx: `chmod -R a+rX dist/speed-test`.
