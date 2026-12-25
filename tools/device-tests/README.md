# Device tests

Check a device's screen, keyboard, mouse, touch, sound, camera, sensors and more, in the browser. Nothing is sent anywhere: every test runs on the visitor's device and no result leaves it.

- Kind: ours. The code is in this repository, in `app/` (React, TypeScript, Vite, Fenix UI). License: AGPL-3.0-only.
- Languages: English and Arabic. Central Kurdish is optional and not added now.

## Pages

In menu order. Every test page starts with a start card (a mark, what will happen, one Start button) or listens at once; see "Page pattern".

1. Home: a card per page, in menu order; Device check has the wide card (`/device-tests/`).
2. Device check (row 68): one table of every test in five groups (Screen, Input, Sound and camera, Sensors and location, Device). "Run checks" runs the ticked automatic checks together, each with a 20-second limit; one that does not answer in time reads "No answer in time". A test only a person can judge has its own answer buttons and a link to the test; Vibration has a "Buzz now" try. The stuck pixel fixer starts unticked. Answers are kept for the tab (session storage), and the table can be copied or saved as a text file.
3. Screen info (row 54): screen size, real pixels, window size, pixel density, colour depth and range, HDR, orientation, touch points; measures the refresh rate continuously and shows the highest seen.
4. Device info (row 67): browser, system, device type, the maker's model code where the browser gives one, processor threads, memory, languages, time zone, connection, storage and graphics card.
5. Touch test (row 55): fingers and pen draw on an area; strokes are stored as positions relative to the area (0 to 1); a grid mode lights touched cells; a Full screen button.
6. Keyboard test (row 56): Start, then every key lights on a drawing (full size, laptop or ISO layout); Escape twice ends it.
7. Mouse and touchpad test (row 57): listens at once in a box: buttons, clicks, double-clicks and their speed, wheel, pointer trail.
8. Microphone test (row 58): Start shows a live wave and level; records with Start and Stop up to 60 seconds and plays back; shows what the browser applied (echo, noise, gain).
9. Speaker test (row 59): left, right or both play a three-note chime; a 20 Hz to 20 kHz sweep over 10 seconds; volume and output device.
10. Headphone test (row 60): the same chime per ear; a low hum in phase and with one side inverted to check the wiring; a balance control.
11. Camera test (row 61): live picture with the size and frame rate the camera gives, settings, photo with Save as PNG.
12. Location test (row 66): position, accuracy, source estimate and a plot of the fixes (no map); can follow the position.
13. Sensors test (row 62): bubble level, tilt, motion and rotation readings, compass, ambient light and magnetometer where the browser has them.
14. Vibration test (row 63): short, long and pattern buzzes, and a question whether it was felt.
15. Battery info (row 64): level, charging state, time to full or empty; shown at once.
16. Gamepad test (row 65): buttons, sticks and triggers of a connected controller, and a rumble button.
17. Stuck pixel fixer (row 53): flashes pure red, green, blue, white and black, or shows them solid to find stuck pixels, in a movable square or over the whole screen, after an epilepsy warning the visitor must accept. The whole-screen mode uses the browser's full-screen mode, and a full-size dialog where the browser has none.
18. Bluetooth, USB and NFC (`connections`): says which of the three this browser offers; a button each for Bluetooth and USB opens the browser's own device chooser, and NFC scans for tags.
19. Network (`network`): online or offline now, and the browser's own estimates of the connection.

Rows are from `docs/fnx-tools-picks.json`.

## How it is built

The build needs a `fenix_ui` checkout beside fnx-tools (`../fenix_ui` from the repository root), built there with `npm run build`; the app links it as `"@fenix/ui": "file:../../../../fenix_ui"`.

`build.dir` is `app`; `build.commands`: `npm ci`, then `npm run build` (typecheck, then `vite build`); `build.out` is `dist`. Vite's `base` is `/device-tests/`, so every address is under `/device-tests/`.

The version in the footer and the About dialog is read at build time (`app/src/app/about/readBuildInfo.ts`, run by `app/vite.config.ts`): the number is `version` in `tool.json`, and the short hash and date are those of the last git commit that touched this folder. Without git or a commit, the dialog shows the version alone. `app/package.json`'s own version is not used.

Inside `app/`: `npm run check` runs typecheck, lint (Biome with Fenix UI's config) and tests (Vitest).

## Fenix UI check exemptions

Approved by the owner on 2026-11-09:

1. Colour check: the 5 test-pattern colours in `app/src/tests/stuck-pixel/flashColours.ts`. Fixing a stuck pixel needs pure red, green, blue, white and black, not theme colours.
2. Screen-size check: `screen.width` and `screen.height` in `app/src/tests/screen-info/useScreenFacts.ts`. Showing the screen size is the page's job; layout never reads them.

## Changes we make

None: this is our own code, with no patches.

## Headers and routing (`serve`)

- No extra headers.
- `spa: true`: each test has its own address (`/device-tests/<test>`); a reload there must open the app.

## Outside addresses

None contacted. The scan lists, in the files but not contacted:

1. `react.dev`: the address React puts in its error messages.
2. `base-ui.com`: the address Base UI puts in its error messages.
3. `tailwindcss.com`: the license comment at the top of the CSS.
4. `www.w3.org`: SVG and XML namespaces.
5. `fnx.codes`: the footer company link; a link the visitor clicks, not a request.

## What each test needs from the browser

Camera, microphone, sensors, location, battery and game controllers need https (or `localhost`); over plain http the page says https is needed. A missing browser feature shows a "not supported in this browser" panel naming what is missing; a refused permission shows a "permission refused" panel with how to allow it and a Try again button.

1. Screen info: screen and window readings the browser exposes; the refresh rate is counted from animation frames while the tab is visible.
2. Touch: touch or pointer events. A Full screen button uses the Fullscreen API where present.
3. Keyboard: key events. The keys stay where they are on the physical keyboard in Arabic too. On Apple devices the command key shows as ⌘ Cmd.
4. Mouse and touchpad: pointer and wheel events. Back and forward buttons behave differently between browsers.
5. Microphone: microphone permission and Web Audio (`AudioContext`; browsers with only `webkitAudioContext`, Safari before 14.1, show "not supported").
6. Speakers and headphones: Web Audio. Left and right are the physical channels, never mirrored in Arabic. Choosing the output device needs `setSinkId`; where the browser lacks it the choice is hidden with a note. Where the browser has it but names no output device yet (Chrome and Edge before a microphone permission), the page offers a button that asks for the microphone once and stops it at once, so the device names appear.
7. Camera: camera permission.
8. Sensors: device orientation and motion events; on iPhone the visitor must allow motion access after pressing Start. Ambient light and magnetometer use the Generic Sensor API, which most browsers do not have; each missing one is named.
9. Vibration: `navigator.vibrate`. iPhones do not let websites vibrate; desktops have nothing to vibrate.
10. Battery: `navigator.getBattery`, missing in Firefox and Safari.
11. Gamepad: the Gamepad API. Rumble uses `vibrationActuator` where present.
12. Location: location permission. No map and no outside address.
13. Device info: what the browser says about itself. The model code comes from the browser's client hints, or from the user agent text where it has no hints; where there is none the row says so (Apple gives only the family). An iPad that reports itself as a Mac is shown as a computer.
14. Bluetooth, USB and NFC: Web Bluetooth (`navigator.bluetooth`), WebUSB (`navigator.usb`) and Web NFC (`NDEFReader`); all three need https (or `localhost`) and are Chromium features, NFC on Android only. The page shows the name and ids of the device the visitor picks and connects to nothing.
15. Stuck pixel fixer: the Fullscreen API on an element; where it is missing or refused, a full-size dialog. The Screen Wake Lock API keeps the screen on where present.
16. Device check: session storage (kept for the tab) and the checks of the pages above; Copy uses the clipboard, Save as text file makes the file in the browser.
17. Network: `navigator.onLine` and its `online` and `offline` events. Speed class, download speed, round-trip time, data saver and connection type come from the Network Information API (Chromium only); each row says "Not available in this browser" where it is missing. No speed test: it would need an outside server.

## Opening download size

File sizes on disk, not a browser measurement (2026-12-21, build in `dist/device-tests/`): `index.html` plus the 24 scripts, module preloads and the stylesheet it names directly come to 1,429,529 bytes (about 1.4 MB) uncompressed and 410,572 bytes (about 401 KB) gzipped (`gzip -c <file> | wc -c` per file, summed). The largest are the entry script (`index-*.js`, 600,493 bytes), the stylesheet (302,012) and the shared code (`shared-*.js`, 224,402). Not counted: the 7 font files in `assets/` (432,824 bytes), of which the browser fetches only the ones the page uses, and each test's own script, fetched when its page opens. What a browser really downloads is not measured yet.

## Not checked yet

As of 2026-12-21:

1. Nothing has been verified on a real phone.
2. Nothing behind a permission prompt has been verified: the live wave, the camera picture, the location plot and the sensor readings.
3. The flashing of the stuck pixel fixer has not been run.
4. Apache (port 7798) has not been checked this round.
5. The owner's browser check, steps 3 and 4 of "A tool is done when" in the root `README.md`. Until then `tool.json` keeps `"deploy": false`.

## Page pattern

Model: Microphone, `src/tests/microphone/`. The frame draws the page title with the test's icon and intro line; a page starts below it. Everything is Fenix parts; no colour, radius, shadow or border classes of our own.

1. Page root: `Stack gap="md"`. Order, top to bottom: notices (`Alert`, only for something that went wrong while the page still works), the test card, the settings card. No free-floating buttons or text between cards.
2. The test card is one `Card` that holds the test's live view, in the same place in every state, so the page never jumps:
   1. Before Start: `TestStartPanel` (`src/shared/TestStartPanel.tsx`) inside `CardContent`: the test's menu icon large, a short title saying what the visitor will see, one or two sentences, and the one primary Start (`Button size="xl"`). Pages with no start card (Mouse, Touch, Gamepad, Battery, Screen info, Device info, Network, Bluetooth, USB and NFC, Device check) listen or show at once.
   2. Permission refused: `PermissionRefusedPanel` takes the start panel's place in the same card; its Try again is the retry.
   3. Running: `CardHeader` with `CardTitle` = state plus `Dot`, `CardDescription` = the device's name where the browser gives one, `actions` = Stop (`variant="outline"`). `CardContent` holds the live view, the live readings, a `Separator`, then the follow-up actions (Record, Take photo, Play sweep).
3. One default-variant button visible at a time, the next thing to do (Start, Record, Stop recording, Play back); the rest are `outline`. Start is `xl`. Icons only where they carry meaning.
4. Live readings: a label row (name, then a `Badge` for a warning and the held value), a `Progress size="lg"` meter (`tone="error"` out of range), and one `Text role="status" size="sm"` line of advice. Warnings hold about 1.5 seconds so they do not flicker.
5. Numbers and times go through `formatNumber` or `formatPercent`, inside `<bdi dir="ltr">` with `Text numeric`; a phrase with a number in it goes through `NumberPhrase`. Times read `m:ss`.
6. Settings card: `CardHeader` ("Settings" and what a change does), then a `FieldGroup`: the device picker as `Field` with `Combobox`; choices as a `FieldSet` with `FieldLegend variant="label"` and a `Switch` per `Field orientation="horizontal"`. Settings are visible before Start.
7. Facts the browser or device reported: in the settings card under a `Separator`, as `ItemGroup divided` of `Item size="sm"`. On/off values are `Badge size="sm"`; unknown values read "Not shared by this browser". Long lists (Device info, Screen info, Sensors, Touch, Network, Bluetooth, USB and NFC) are a `TableView`.
8. Moving drawings (canvas or SVG of our own, only where Fenix has no part) take colours from the brand variables or colour classes, have `role="img"` and an `aria-label`, and stop on Stop, on leaving the page and while the tab is hidden. The sound wave also stops under `useStillMotion()` and the still reading stands in. Moving drawings read in the reading direction.
9. `NotSupportedPanel` replaces the whole page; a missing sub-feature inside a card is `Empty look="line" kind="no-data"`.
10. Phone (390 px wide): no layout of our own; cards stack, `CardHeader` actions fall under the title, `Row`s wrap.

Per page: Camera (picture, Take photo, frame rate; size and facing choices, mirror switch), Speakers and Headphones (Start opens the card with Left, Right, Both and the sweep or phase check; volume in settings), Location (fix plot, Find again), Sensors (bubble level, readings in a `TableView`), Vibration (start panel, then the buzz buttons), Battery (card at once), Keyboard (start panel), Stuck pixel fixer (start panel; mode, speed and colours in settings).

## Left out on purpose

Ideas that were considered and are not in the code:

1. Battery: a line saying Safari and Firefox never offer it and Chrome on Android does.
2. Camera: focus mode, focus distance and tap to focus; a full-sensor still through `ImageCapture.takePhoto()`; a hint or button to try every lens; telling a page-blocked camera (`SecurityError`) from a refusal.
3. Microphone: two-channel levels to prove both microphones; a latency row.
4. Permission state before Start (`navigator.permissions.query`) for camera, microphone and location.
5. Location: wording on the refused panel that location may be off in the system settings; speed in km/h.
6. Device info: touch screen and pointer type (`pointer`, `hover` media queries).
7. Keyboard: a key rollover count to show ghosting.
8. Mouse: polling rate; a notice on a phone that there is no mouse.
9. Screen info: orientation lock test; the visible area (`visualViewport`) and whether the on-screen keyboard is open.
10. Sensors: levels rotated by the screen orientation when the phone is held sideways; the accelerometer, gyroscope and other Generic Sensor readings; a check of the old iPhone motion units (needs a real iPhone).
11. Speakers: a "hold the phone sideways" hint; a volume check at several levels.
12. Stuck pixel fixer: confirming on a phone that a tap stops a run (needs a real phone).
13. Touch: a grid of fixed-size cells (it is 8 by 12 whatever the screen); report rate or latency.
14. Vibration: a pattern editor for on and off times.
15. New tests: storage quota and persistence, screen wake lock, a colour and banding screen test, the share sheet.
16. Skipped as not worth it: trigger rumble on Xbox controllers, the proximity sensor and other readings a page cannot get (barometer, fingerprint).

Decided leftovers:

1. Caps Lock on a Mac may show as held.
2. An Android on-screen keyboard may close in the middle of the Keyboard test.
3. Device check readings stay in the old language after a language switch until the next run.
4. Changing a microphone setting while recording restarts the microphone and drops the recording.
5. Desktop pages keep a narrow column.

## Faults in Fenix UI seen here

They cannot be fixed in this tool.

1. The header theme button is 40 by 40 px on touch screens.
2. The footer company link is 14 px high.
3. Buttons are 42 px high on touch screens.
4. Menu text is cut by 4 to 8 px at desktop sizes.
5. The menu does not scroll to the current entry.
6. The selected option of a choice group is amber and fails contrast.
7. Unticked checkboxes have a red outline.
8. The alert title is fixed at heading level 5.
9. A click on the `NavHeader` brand reloads the page.
10. The shell header has no notch padding.
11. `TableView` cannot carry an accessible name.

## Build and check

1. Build from the repository root: `npm run build:one -- device-tests`. It needs a `fenix_ui` checkout beside fnx-tools, built there.
2. Inside `app/`: `npm run typecheck`, `npx biome check .` and `npm run test`; `npm run check` runs all three.
3. Built files must be world-readable for the Docker nginx: `chmod -R a+rX dist/device-tests`.
