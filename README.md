# fnx-tools

The tools of [fnx.tools](https://fnx.tools): free tools for students, academics and everyone, most of them running fully in the browser.

Each tool is one folder under `tools/`. The build fetches each pinned release or commit, checks it, applies our few patches, and writes everything to `dist/`, the one folder that is deployed. `dist/` runs as is on shared hosting (Apache) or in the Docker image in `docker/` (nginx).

```
npm install
npm run build
npm run check
npm run serve     # needs Docker (on Windows, inside WSL); start only for a release check; stop right after: npm run serve -- --stop
```

## A tool is one folder

- `tools/<id>/tool.json` describes it fully and must match `contracts/tool.schema.json`: names and summary in English and Arabic, category, kind, source, license, version, how we get it, how it is served, the outside addresses it contacts, the dates (added, updated, checked) and the history of every version.
- `tools/<id>/README.md` says what it is, where it comes from, how it is built, and every change we make.
- `tools/<id>/patches/*.patch` are our changes, if any (see below).
- Adding a tool is adding a folder. Removing it is deleting the folder. Nothing else lists tools.
- `"deploy": false` while a tool is being added or fixed: `npm run build` skips it, `npm run build:one -- <id>` still builds it. Remove the flag once the tool passes every check.

## How we get a tool

- `kind: "hosted"`: an upstream release file (`release.url`), checked against `release.sha256`, unpacked from `release.root`.
- `kind: "source"`: one exact upstream commit (`build.commit`; `build.ref` is only its tag or branch, for people). `build.commands` run inside it (none for a ready copy); `build.out` is the folder holding the site. Pin `build.node` when the upstream names a Node version.
- Both: `notices` names the upstream's license and notice files to ship with the tool (needed when they sit outside the deployed folder); `include` keeps only the listed files and folders, `exclude` drops some, `entry` names the opening page when it is not `index.html`.
- `kind: "ours"`: our own app in `tools/<id>/<build.dir>/` (for example `app`). `build.commands` run inside that folder on every build; `build.out` is the folder holding the site. The apps that use Fenix UI take it from `vendor/`.
- `server`: not built yet.

## Our changes: as few as possible

We do not change the authors' work. Credits, icons, author links, star buttons, about pages and the promotion of their own paid versions stay. We never add or change translations inside a tool.

We only change what breaks or leaks on our site, each as one small patch with a clear name:
- base paths, so the tool works under `/<id>/` (prefer the upstream's own setting in `build.env` or the command; patch only when there is none),
- tracking (analytics, error reporting),
- third-party ads and affiliate links, replaced by a visible "Support the author" link to their own site or sponsor page,
- parts that need the authors' servers and cannot work for us.

Make a patch with `git diff` inside the checkout (`.cache/src/<id>-<commit>/`) or between two copies of a release file, and save it as `tools/<id>/patches/NNN-what-it-does.patch`. The build applies them in name order and stops when one no longer applies.

## Served the same way everywhere

`dist/` runs as is on shared hosting (Apache reads `dist/<id>/.htaccess`) and in our Docker image (nginx reads `dist/<id>/.nginx.conf`). Both files are written by the build from the tool's `serve` block; never edit them.
- `dist/tools.json` carries `Access-Control-Allow-Origin: https://fnx.tools` (never `*`, and no other root file) so the homepage can read it; the build writes it into `dist/.htaccess` and `dist/.nginx.conf`.
- Text and WebAssembly types are compressed (gzip, files of 1 KB or more on nginx); images, fonts, archives and the `.gz`/`.br` files a tool ships are never compressed again.
- `serve.headers`: extra response headers (for example the two that WebAssembly threads need).
- `serve.spa: true`: apps that route in the browser get their `index.html` for any path that is not a file.

## A tool is done when

1. `npm run check` passes and `npm run build:one -- <id>` builds it from a clean `.cache`.
2. `npm run scan -- <id>` shows no root paths outside `/<id>/`, and every outside address it contacts is in `outside` with the reason. Addresses in the files are not always contacted; the browser check decides.
3. It opens at `http://127.0.0.1:7799/<id>/` (nginx) and `http://127.0.0.1:7798/<id>/` (Apache) with no console errors, and only the listed outside addresses are contacted. A tool that needs https to work (LiveCodes) is checked after the first https deploy.
4. Its main job works once (compress an image, merge two PDFs, draw and export a diagram).
   Also note what it downloads when it opens (the bytes transferred until it is ready). That is the size that matters: disk space on the server does not, so never trim files a visitor only fetches on use (other languages, engine variants, assets of one feature).
5. Its README is complete.

## Commands

- `npm run build` builds every tool into `dist/`; `npm run build:one -- <id>` builds one.
- `npm run scan -- <id>` lists root paths and outside addresses in a built tool.
- `npm run serve` serves `dist/` with nginx (port 7799) and Apache (port 7798) in Docker, with a temporary home at `/` (the homepage mockup, listing the built tools) and an index at `/tools/` (both from `dev/`, never deployed; the ids `home` and `tools` are reserved); `npm run serve -- --stop` stops them. On Windows it uses Docker inside WSL.
- `npm run image` builds the Docker image `fnx-tools:local` from `dist/`.
- `npm run updates` records today's check and any newer version; `npm run updates:apply` takes newer versions of hosted tools.
- `npm run upload -- <local|home|widgets|api|stats|data> [--dry-run] [--from <folder>] [--yes]` sends a built folder to its host over FTPS, only what changed. See "Uploading".
- `npm run build:server -- [--data-dir <folder on the host>]` makes the folder of the `api` target. `npm run host:check -- <facts|schema|mail|lock> [--data-dir <folder>]` is the only way to learn the host's facts. See "Uploading".
- `npm run check` runs lint and the checks.

## Uploading

- The live copies are on the shared host: https://fnx.tools is the homepage, https://fnx.tools/widgets/ the widget store, https://fnx.tools/api/ the homepage's PHP, https://local.fnx.tools the tools, plus the statistics and data sites.
- A long upload (thousands of files) is run as `FNX_UPLOAD_PARALLEL=1 npm run upload -- ...`: at the usual three files at a time the shared host starts refusing visitors.
- Changes reach the live sites only through FTPS with `npm run upload`. Never edit, add or delete files on the host by any other way: the next upload trusts `.fnx-upload.json` on the host to know what is there.
- Logins live in `fnx-home/.ftps.env` (never committed). Each login is six lines, `<PREFIX>HOST`, `PORT`, `MODE`, `USER`, `PASS`, `DIR`, with the prefix `LOCAL_FTPS_`, `HOME_FTPS_`, `STATS_FTPS_` or `DATA_FTPS_`: `HOST` is the FTPS server name, `PORT` its port, `MODE` is `explicit` (FTP upgraded to TLS, usually port 21) or `implicit` (TLS from the first byte, usually port 990), `USER` and `PASS` the account, `DIR` the account's folder for that site (a target with a subfolder adds it below `DIR`). A missing or bad field stops the run naming the field only and the server settings in `fnx-home/.server.env`. Never put a value from either into a message, a log or a file. Variables already in the environment take the file's place for the same names.
- Targets, each with its own folder on the host and its own `.fnx-upload.json` in it:
  - `local` (LOCAL_ login): sends `dist/`.
  - `home` (HOME_ login, the login's folder): sends the homepage's `app/dist/`; refuses a folder not named `dist` and any top-level `server`, `api` or `widgets`.
  - `widgets` (HOME_ login, subfolder `widgets`): sends `fnx-home/frame/` by default (its `README.md` is left out) or the folder given with `--from`; never deletes.
  - `api` (HOME_ login, subfolder `api`): sends the folder `npm run build:server` made.
  - `stats` (STATS_ login) and `data` (DATA_ login): send the folder given with `--from`. Programs on those hosts write their own files; the tool removes only files it sent itself. On `data` (Cockpit) the folders `config`, `storage` and `.spaces` are sent once and then never overwritten or removed, so a newer Cockpit leaves the settings and the authors' data alone.
- Targets that share a login (`home`, `widgets`, `api`) are checked by their final folders: the same folder, or one inside another that does not refuse it, stops the run. A target never touches files outside its own list.
- Add `--dry-run` first: it reads the host's list and prints what would be sent and removed.
- After every upload the tool writes `.fnx-upload.json` into the site folder: each file sent and its SHA-256. The next run sends only new or changed files and removes only files named in that list. Files it never sent are never touched.
- `.fnx-upload.json` and its `.fnx-upload.json.part` copy (present during each save) are never served: the tool sends the folder's `.htaccess` with a rule that denies both (appended to the sent copy only; the local file is not changed). The rule counts as present only when the file holds the tool's own rule text; a file that merely names `.fnx-upload.json` gets the rule appended. A folder with no `.htaccess` gets one, except `widgets`, whose folder is part of a site that has its own. A target that creates an `.htaccess` stops, before sending anything, when the host already has one the tool did not send.
- Order: every other file first, and the next group starts only when all of the one before were sent; then the pages (every `.html` file, `manifest.json`, `manifest.webmanifest`, `tools.json`); then the service workers (`sw.js`, `service-worker.js`, `serviceworker.js`, at any depth) last of all; then the list. A failure in one group stops the next, so a page never goes live without its files and a new service worker never sits beside an old page. A run cut half-way is finished by running the same command again. A refused connection is retried after 2, 4 and 8 seconds before the run stops. Deletes go three at a time at most, after every file is sent.
- Old files stay: on `home`, a file under a folder named `assets` that is no longer in the build is kept on the host; on `local`, every file that left the build is kept (the tools keep hashed files in folders such as `static/`, `c/` and `dist/`), except pages, service workers, `.htaccess` and `.php` files, which go at once. A kept file is noted in `.fnx-upload.json` (`gone`: path and the date it left); the first upload at least 14 days later deletes it, and a file that comes back loses the note, so a visitor holding the previous version still finds its files. On `home`, any other file that left the build is deleted at once. A list written before this note existed has no dates and is read as it is.
- Before each real `home` upload the folder is copied to `~/.cache/fnx-upload-copies/home/<time>/dist` (outside every repo, newest three kept; a folder identical to the newest copy is not copied again). Going back is `npm run upload -- home --from <that dist>`.
- A person is asked "Send N files and remove M? (y/n)"; the daily job passes `--yes` or calls `upload()` / `runTarget()` from `scripts/upload.mjs`.
- `npm run build:server` writes `~/.cache/fnx-server-build/` from `fnx-home/server`: no tests, samples, notes, SQL or dotfiles, and a `config.php` (mode 600) made by php from `config.sample.php` with the values of `.server.env`, the tool ids of `tools/` and the card ids of the homepage. A missing field stops the build naming only the field. An empty `DATA_DIR` needs `--data-dir`. The folder holds secrets: delete it when done.
- `npm run host:check -- facts|schema|mail|lock` sends a one-time PHP file (random folder name under `api/`, random token sent in the `X-Fnx-Check` header and compared as a hash in constant time) with the upload tool, calls it once and removes it, also when a step fails; a failed removal is reported loudly with the folder name and exit code 2. `facts` reports PHP, extensions, `memory_limit`, `display_errors`, disabled functions, the home folder, whether a folder outside the web root can be made and written, both database logins and the database version, `mail()` and the readable access logs. `schema` runs `fnx-home/server/schema.sql`, and refuses any statement that is not `CREATE TABLE IF NOT EXISTS`. `mail` sends one test mail to the admin address and says whether the host took it. `lock` sets the host's `config.php` to mode 600. The output holds no secret.

## Fenix UI

The interface is built with Fenix UI, which is proprietary. Its source is not in this repo; `device-tests` and `speed-test` use its compiled package, kept in `vendor/`.

## The other repos

- [fnx-home](https://github.com/fnx-tech/fnx-home): the homepage and its server.
- [fnx-home-widgets](https://github.com/fnx-tech/fnx-home-widgets): the widget store and its rules.

## License

The code in this repo is AGPL-3.0. Each tool keeps its own license, named in its `tool.json` and shipped with it.
