# krausest js-framework-benchmark reproduction: Rocket State vs Legend-State

Legend-State's performance page
(<https://www.legendapp.com/open-source/state/v3/intro/fast/>) shows results from the
[krausest js-framework-benchmark](https://github.com/krausest/js-framework-benchmark).
This directory reproduces those benchmarks locally, in real Chrome, with Rocket State and
Legend-State side by side, so that performance gaps can be found and fixed.

## Apps

| app | library | maps to |
| :-- | :-- | :-- |
| `legend-keyed` | `@legendapp/state` 2.1.15 | the official krausest `keyed/legend-state` app, unchanged except for `createRoot` and the shared module ("Legend-State" column) |
| `legend-optimized` | `@legendapp/state` 2.1.15 | the same app with `<For optimized />` (the "optimized" column) |
| `legend-v3-keyed` | `@legendapp/state-v3` (3.0.0-beta.48) | `legend-keyed` against v3 (v3 still exports `useSelector`, so the code is identical) |
| `legend-v3-optimized` | `@legendapp/state-v3` | `legend-optimized` against v3 |
| `rocket-keyed` | `rocket-state` (built `dist/`) | `<Satellite.Each keyExtractor>`, the counterpart of `legend-keyed` |
| `rocket-recycled` | `rocket-state` (built `dist/`) | `<Satellite.Each>` without `keyExtractor` (rows recycled in place), the counterpart of `optimized` |

All apps share `apps/shared.jsx` (`buildData`, word lists, `Button`, page chrome) and render
identical DOM. The Rocket State apps mirror the Legend-State app line for line: the same actions,
the same row markup, the same selection logic, and no extra guards.

## Running

```sh
pnpm bench:krausest                # pnpm build + build the apps + run everything (10 runs)
pnpm bench:krausest:build          # only bundle the apps into benchmarks/krausest/dist
node benchmarks/krausest/run.mjs --apps rocket-keyed,legend-keyed --benchmarks 01,05 --runs 5
```

| flag | default | meaning |
| :-- | :-- | :-- |
| `--apps a,b` | all six | apps to run |
| `--benchmarks 01,05` | all | benchmark id prefixes (`0x` duration, `2x` memory, `31` Lighthouse's startup rows, `43` first paint) |
| `--runs N` | 10 | samples per app for every duration and memory benchmark |
| `--startup-runs N` | 5 | Lighthouse runs per app |
| `--first-paint-runs N` | 30 | first-paint loads per app, interleaved, each with another build comment |
| `--no-startup` | | skip Lighthouse |
| `--headless` | | no browser window (never for published numbers: see "A visible window") |
| `--out file` | `benchmarks/krausest/results.json` | output file |

Chrome is taken from `CHROME_PATH`, else the standard macOS location, else
`google-chrome` / `chromium` / `chromium-browser` on `PATH`.

`build.mjs` bundles every app with the same esbuild settings (iife, minified, es2020,
`NODE_ENV=production`) and writes `dist/sizes.json` (raw / gzip-9 / brotli-11 of
`main.js` and of `main.js + index.html`). Rocket State is aliased to the repo's built
`dist/index.js` and `dist/react/index.js`, i.e. what npm users get.

## What is measured

**Duration** (01–09, the CPU throttling factors from Legend's page): Chrome runs in a window
on the screen, as in the official runner ("A visible window" below). Every sample uses a
fresh tab. The unmeasured init and warm-up clicks wait until the DOM shows their result and
for two animation frames. Before the measured click the pointer is moved onto the target,
garbage is collected and the CPU throttle is applied. A Chrome trace runs around a real
trusted click (`page.click`, CDP `Input.dispatchMouseEvent`), made after a random wait of up
to one frame (16.7 ms, see "The click and the frame clock" below); the harness then waits two
frames, polls the DOM for the expected result, waits two more frames and 50 ms.
`durationMs` = start of the `click` `EventDispatch` to the end of the first `Commit` after
the last `Paint` on the renderer main thread (idle frames after the work also commit, but
do not paint). `scriptMs` = the top-level JS tasks in that window (the click dispatch, plus
`RunMicrotasks` / `FunctionCall` / `TimerFire` / `FireAnimationFrame`), harness code excluded.
Every measured action is verified (row count, ids, labels, selected class); a sample whose
app did not do the work aborts the run.

**Memory** (21–26): JS heap `usedSize` after two forced GCs (`HeapProfiler.collectGarbage`).

**Startup**: the static server compresses exactly as the official benchmark server does
(`server/app.ts` there): nothing for the CPU, memory and Lighthouse runs, and brotli at its
default settings, again for every request, for files of 1024 bytes or more during the first
paint measurement. `consistently interactive`, `script bootup time` and `main thread work
cost` are Lighthouse's `interactive`, `bootup-time` and `mainthread-work-breakdown` audits
(default mobile emulation, simulated throttling, performance category only). `first paint`
is the `first-paint` entry of a fresh, unthrottled load, taken `--first-paint-runs` times (30)
per app, interleaved over the apps. Every `index.html` carries the official server's
`Cross-Origin-Opener-Policy` / `Cross-Origin-Embedder-Policy` headers: without them Chrome
reports paint times in whole 4 ms steps. Each first-paint run serves the script with a
comment of a few bytes naming the run (`/*build 7*/` at its end, the same sequence for every
app), because the server's quality-11 brotli time moves by up to 10 ms with a few bytes of
content that change nothing (sd about 3 ms over builds): the mean over runs is the official
single sample's expected value, without one build's luck. The comment is never in the bytes
of any other measurement. `total kilobyte weight` is the gzip and brotli size from
`sizes.json` plus Lighthouse's `total-byte-weight` (uncompressed). Because of how the files
are served, `consistently interactive` moves in steps of about 150 ms with the uncompressed
size of the bundle, and `first paint` includes the server's compression time (about 1.2 ms
per KiB of uncompressed bundle): both follow bytes, not the library's speed. If Lighthouse fails, the error is recorded and a clearly
labelled trace approximation (navigation start to first commit after `main.js` evaluated,
4x CPU throttle) is used instead.

Statistics: mean, median, standard deviation and a two-sided 95% confidence interval from
Student's t-distribution (`t(0.975, n-1) * sd / sqrt(n)`). The console table shows mean ± CI
and the factor relative to the fastest app in each row.

### A visible window

Chrome runs in a window on the screen (`launchChrome` in `lib/chrome.mjs`), because the
official runner's does (`headless: false` in its `puppeteerAccess.ts`) and because it changes
every time that is measured. Headless Chrome draws on a fixed 60 Hz clock, and a click's paint
waits for the next tick of it (next section). In a window that wait is not there: the paint
follows the layout.

Until 2026-11-25 this harness ran headless. What that had cost, the same code and apps, 120
samples of each row (130 of select row) headless and then in a window, mean in ms and the
lowest and highest sample:

| Row | Rocket State, headless | Rocket State, window | Zustand, headless | Zustand, window |
| :-- | :-- | :-- | :-- | :-- |
| select row | 7.53 (4.7 to 16.0) | 4.85 (3.9 to 6.8) | 7.38 (4.5 to 16.1) | 5.16 (4.3 to 6.2) |
| remove row | 13.84 (12.2 to 17.5) | 11.51 (10.7 to 12.7) | 14.07 (12.8 to 18.1) | 11.85 (10.8 to 13.1) |
| partial update | 16.55 (14.2 to 20.7) | 14.65 (13.5 to 16.3) | 17.35 (15.2 to 21.3) | 15.21 (13.9 to 17.9) |
| clear rows | 16.41 (14.5 to 19.4) | 14.68 (13.2 to 17.4) | 17.61 (14.8 to 20.7) | 16.05 (14.7 to 19.2) |
| create rows | 27.66 (19.3 to 29.2) | 24.23 (21.5 to 25.4) | 30.13 (21.4 to 31.9) | 26.72 (25.7 to 27.8) |
| swap rows | 70.48 (66.1 to 78.5) | 65.04 (61.6 to 73.5) | 70.78 (67.5 to 77.3) | 65.84 (63.5 to 72.3) |

Every row was 2 to 6 ms slower headless, the same for every app, and the samples of select
row spread over 11 ms where they spread over 2 to 3 in a window. The numbers the official page
publishes look like the window's: its 25 samples of select row for React with Zustand are 4.1
to 5.4 ms, and over its 214 entries the highest sample of select row is typically 1.6 ms above
the lowest. The memory rows are the same to the kilobyte either way. First paint is not: in a
window it no longer falls on whole 16.7 ms frames, so two bundles a few kilobytes apart, which
used to share a frame, are now told apart.

So a run needs the display on and the window uncovered from start to end: `caffeinate -dims`,
and nobody at the machine. `--headless` is for trying something out and never for a number
that is published; `metadata.headless` records it and `pnpm bench:table` says so.

### One screen

The window opens on the main screen (`--window-position=0,0`), and the run notes how many
frames a second it is given at its start and after every benchmark
(`metadata.machine.framesPerSecondAtStart`, `framesPerSecondByBenchmark`). `pnpm bench:table`
and `BENCHMARKS.md` say so when the figure changed during a run.

That is because the wait a window does not have ("A visible window") is a property of the
screen, not of the window. On a laptop's own variable-refresh screen (120 frames a second) the
paint follows the layout. On a second monitor at a fixed 60 Hz it waits for the monitor's next
tick, as it does in headless Chrome. Run 12 (2026-11-25, at night) found this out: a 60 Hz
monitor was attached, Chrome opened on it, and the monitor was not there for part of the
night. Zustand's app, whose code was the same in all three runs, mean in ms:

| | run 8, headless | run 11, laptop screen | run 12 |
| :-- | --: | --: | --: |
| create rows | 30.13 | 26.69 | 30.12 |
| partial update | 17.35 | 15.25 | 17.22 |
| select row | 7.38 | 5.05 | 7.49 |
| remove row | 14.07 | 12.29 | 14.02 |
| append rows | 30.02 | 27.72 | 27.12 |
| clear rows | 17.61 | 16.00 | 15.88 |

The first four rows of run 12 are the headless figures and the last two the laptop screen's:
one table measured on two clocks, with intervals two to six times as wide on the first six
rows. Every app saw the same conditions sample by sample, but such a run is not published.
A three-minute check with the monitor still attached and the window on the laptop's screen
gave run 11's figures back (create rows 26.5 ms, select row 5.2 ms for Zustand).

### The click and the frame clock (headless Chrome)

This section is about headless Chrome, which the harness used until 2026-11-25. It is kept
because the wait it describes is why the window matters, and because the random wait before
the click is still there (it costs nothing and keeps the click anywhere in the frame cycle).

Headless Chrome draws on a 60 Hz clock. After the click's script and layout, the main thread
waits for the next tick of that clock before it paints, so a measured duration is
`max(end of layout, next tick) + paint`. Where the click falls in the 16.7 ms cycle decides
how long that wait is, and for the short rows (select, remove) the wait is a large part of
the total.

Until 2026-11-25 the click fell at a nearly fixed point of the cycle, a different one for each
app: the steps before it end on an animation frame (`nextFrames` after the hover) and then
take a time of their own in each app (collecting its garbage, mostly). Traced with the frame
times Chrome reports (`Scheduler::BeginFrame`, 16 samples per app, remove row): the pointer
reached Rocket State's and Zustand's page 0 to 2 ms after a tick and Recoil's 1.5 to 5.5 ms
after one, so Recoil's next tick came about 2 ms earlier after its click, before its layout
had ended, and it seldom waited. The official runner has no frame-aligned step before its
click (trace start, a 50 ms wait, a garbage collection, the click).

`waitForRandomFramePhase()` in `run.mjs` waits a random part of one frame interval before
the click, for every app. What that changed in headless Chrome, 60 samples per app against
the 120 of the last table measured with the lock (ms):

| Row | Rocket State | Legend-State | Zustand | Jotai | MobX | Redux | Recoil |
| :-- | --: | --: | --: | --: | --: | --: | --: |
| remove row, locked | 14.91 | 15.25 | 14.99 | 14.74 | 15.00 | 14.94 | 14.02 |
| remove row, random | 13.58 | 14.94 | 13.88 | 13.93 | 13.84 | 13.97 | 14.04 |
| select row, locked | 5.90 | 6.98 | 7.98 | 13.01 | 7.41 | 7.66 | 21.74 |
| select row, random | 7.37 | 7.63 | 8.66 | 12.77 | 8.33 | 8.33 | 21.74 |

The lock had cost Rocket State a millisecond on remove row and given it a millisecond and a
half on select row. Partial update and clear rows (16 ms) moved by 0.1 to 0.7 ms; the rows of
26 ms and more do not wait for a tick (one arrives while the script runs). The random wait
makes the short rows noisier, as they are for a real click: with it, a sample of select row
is 4 to 7 ms when a tick is waiting and 9 to 15 ms when it is not.

### Differences from the official harness

- The official runner uses WebDriver / Playwright with its own trace parser and computes
  click-to-paint; this one uses puppeteer-core and the trace rule above. Its numbers are
  close to, but not interchangeable with, the published ones (and this machine differs).
- The official benchmark uses bootstrap CSS; here one small inline stylesheet (identical for
  every app) gives rows realistic layout cost.
- Startup uses the current Lighthouse rather than the official harness's pinned one.
- Before the startup rows, one Lighthouse run of the first app is made and thrown away: the
  first navigation Lighthouse makes in a Chrome is a cold one, and was otherwise the first
  sample of the first app of the list in every run.

## Fairness rules

- The Legend apps are the official krausest code; the only changes are `createRoot` and the
  shared module. Never tune them, and never tune the harness for one library.
- Identical DOM, CSS, data generation and build settings for every app; one React (19) and
  one Chrome for all.
- Runs are interleaved: run 1 of every app, then run 2, ..., with the app order rotated on
  every run, so drift and thermal effects hit all apps equally.
- Run it with nothing else using the machine. The run records the share of processor time
  in use before it starts Chrome (other programs only) and while each benchmark is measured
  (the run included): `metadata.machine` in `results.json`, the environment table of
  `BENCHMARKS.md`. `pnpm bench:table` says so when other programs were using the processor:
  the comparison still holds then (same conditions for every app), but every time is slower
  and noisier. (Not the load average: it is 3 to 5 on a desktop whose processors are idle.)
- Leave the machine alone while it runs: Chrome's window has to stay on the screen and
  uncovered ("A visible window"), and the display has to stay on.
- Run it on AC power. A laptop on a low battery is given less power, which the share of
  processor time does not show: at about 20% charge "clear rows" took 29 ms instead of 16. The
  run records what the machine ran on for every benchmark (`metadata.machine.powerSourceByBenchmark`)
  and `pnpm bench:table` says so when any of it was measured on battery. Keep the machine awake
  too: `caffeinate -dims pnpm bench:compare`.
- A sample whose tab goes away under the harness (Chrome ended a renderer, the browser was
  closed) is taken again, in a fresh tab and a fresh browser if need be, up to three times.
  That says nothing about any app, so the run goes on; how many samples of which benchmark
  were taken again is in `metadata.machine.retriedSamples` and in both reports. An app that
  did not do the work still fails the run at once.
- Rocket State is benchmarked from its built `dist/` output.
