---
title: 'React State Management Benchmark: All Rows and Method'
description: Nine React state libraries build one table app in real Chrome. Every row, version and setting is published. This is our own benchmark.
date: 2026-12-11
author: rocket-state-team
topic: state-management
keywords:
  - benchmark
  - performance
  - React state management
  - Redux
  - Zustand
  - MobX
  - Jotai
  - js-framework-benchmark
takeaways:
  - This is the Rocket State team's own benchmark. It is fully published and reproducible, but a vendor ran it, so it is not independent.
  - Nine libraries build the same table app in real Chrome, and on every speed row Rocket State is ahead of or tied with every other library; swap rows is the tie.
  - Rocket State spends more gzip than most of the libraries measured and paints its first frame later than most; the rows it leads, every speed row and most memory rows, are the ones a user feels after the page is open.
  - One synthetic table app on one machine says nothing about your app. Use the rows to find the operations that matter to you, then measure those.
faq:
  - question: Why does the report use means and not medians?
    answer: The report's cells are means with a 95% confidence interval. The raw file keeps each sample, median, standard deviation, minimum and maximum, so you can recompute with any statistic.
  - question: Where is the raw data?
    answer: In the repository. benchmarks/krausest/results.json holds every sample of every timed row, benchmarks/comparison.json holds the means, intervals and verdicts the charts read, and BENCHMARKS.md is the generated report.
  - question: Why is Recoil measured on React 18?
    answer: Recoil is archived and does not run on React 19, so its app alone is bundled with React 18. Its bundle-size and startup figures benefit from the smaller React; the table of what each library adds compares it against a React 18 baseline for that reason.
  - question: Does a faster row here mean a faster app?
    answer: Not by itself. The rows time one synthetic table on one machine. Use them to find which operation resembles yours, then measure that operation in your own app.
order: 10
---

Every state library says it is fast. Most of the numbers behind that claim come from the library's author, on one machine, with the method left out, so a reader cannot tell a result from a sales line. This article publishes the whole of one benchmark instead: every row, the ones another library leads included. ("State" is the information an app remembers; a state library holds it and tells your screen when it changes.)

The Rocket State team wrote and ran this benchmark: it is our own, reproducible but not independent. <Fact name="benchmark.libraryCount" /> libraries (Redux, Redux Toolkit, Zustand, MobX, Jotai, Valtio, Recoil, Legend-State and Rocket State) each build the same table app, and real Chrome times it. Counted as the Rocket State home page counts them (the lowest mean against every other library), Rocket State leads <Fact name="bench.led.speed" /> of <Fact name="bench.tests.speed" /> speed tests and <Fact name="bench.led.memory" /> of <Fact name="bench.tests.memory" /> memory tests. What it spends for that is bytes: more gzip, and a later first paint. It is one synthetic app on one machine, and every row, version and setting is below.

## What did we control, and what can you check?

We wrote the harness, picked the libraries, wrote the Rocket State apps and three of the others, and ran everything on one machine. What we can offer in place of independence is that every input is public, every row is published, the ones another library leads included, and the verdict rule is fixed in code. The run is stored in the repository and was not repeated for this article. If you do not trust our run, the commands to make your own are at the end.

## Which libraries and versions were measured?

The harness measures <Fact name="benchmark.appCount" /> apps for <Fact name="benchmark.libraryCount" /> libraries (Legend-State appears as 2.x and v3, and Legend-State and Rocket State each in two list modes; the tables compare one app for each library). Every app draws identical HTML and performs identical operations. Where the js-framework-benchmark project has an official app for a library, that app is used.

| Library | Version | Where its app came from | In its own words |
| :-- | :-- | :-- | :-- |
| Rocket State | <Fact name="benchmark.rocketVersion" /> | mirrors the official Legend-State app line for line | built by the authors of this benchmark |
| [Legend-State](https://www.legendapp.com/open-source/state/v3/intro/introduction/) | <Fact name="benchmark.legendVersion" /> (v3: <Fact name="benchmark.legendV3Version" />) | official js-framework-benchmark app | v3 "is in Beta" |
| [Zustand](https://zustand.docs.pmnd.rs/) | <Fact name="benchmark.zustandVersion" /> | official app, adapted: it was written for Zustand 4 | "a tiny, predictable store" |
| [Jotai](https://jotai.org/) | <Fact name="benchmark.jotaiVersion" /> | written for this comparison | "primitive and flexible state management for React" |
| [Valtio](https://valtio.dev/) | <Fact name="benchmark.valtioVersion" /> | official app | "proxy state made simple" |
| [MobX](https://mobx.js.org/README.html) | <Fact name="benchmark.mobxVersion" /> with mobx-react-lite <Fact name="benchmark.mobxReactLiteVersion" /> | official app | "simple, scalable state management" |
| [Redux Toolkit](https://redux.js.org/toolkit/) | <Fact name="benchmark.reduxToolkitVersion" /> with react-redux <Fact name="benchmark.reactReduxVersion" /> | written for this comparison, using `configureStore` and `createSlice` | "the official, opinionated, batteries-included toolset" for Redux |
| [Redux](https://redux.js.org/) | <Fact name="benchmark.reduxVersion" /> with react-redux <Fact name="benchmark.reactReduxVersion" /> | official app | "predictable and maintainable global state management" |
| [Recoil](https://github.com/facebookexperimental/Recoil) | <Fact name="benchmark.recoilVersion" /> | written for this comparison | "experimental"; the repository was archived on 1 January 2025 |

We read each library's own front page or introduction for the last column. Two details matter. Recoil does not run on React 19, so its app alone uses React <Fact name="benchmark.react18Version" />; every other app uses React <Fact name="benchmark.reactVersion" />. And the Jotai, Redux Toolkit and Recoil apps are ours, written the way each library's documentation teaches; each is a short file in `benchmarks/krausest/apps/`. Newer releases of Redux Toolkit (2.16.0), Jotai (3.1.0) and MobX (7.1.8) have since been published; the other versions measured were the latest when we wrote this.

## What does the benchmark app do, and how is it timed?

The app is the table from the [js-framework-benchmark](https://github.com/krausest/js-framework-benchmark), which describes itself as a simple benchmark that creates a large table of random rows and times operations on it, rendering included. Legend-State's own performance page publishes results from the same benchmark, and our harness reproduces it. The harness follows the official runner's operations, warm-ups, CPU slowdowns and server behaviour, but it is a reproduction, not the official runner. The nine timed operations are:

| Operation | What happens | CPU slowdown |
| :-- | :-- | :-- |
| create rows | create 1,000 rows | none |
| replace all rows | replace 1,000 rows | none |
| partial update | update every 10th row of 1,000 | 4x |
| select row | highlight one row | 4x |
| swap rows | swap two rows of 1,000 | 4x |
| remove row | remove one row of 1,000 | 2x |
| create many rows | create 10,000 rows | none |
| append rows | add 1,000 rows to a table of 1,000 | none |
| clear rows | clear 1,000 rows | 4x |

A CPU slowdown makes Chrome run as if the processor were that many times slower, so that short operations take long enough to compare.

Each timing starts at a real click and ends when Chrome has painted the result, read from Chrome's performance trace, not from a JavaScript timer. Every sample uses a fresh tab, and the harness checks the page afterwards, so an app that skipped the work aborts the run. Memory is the JavaScript heap after two forced garbage collections (the browser's clean-up of memory nothing uses). Startup rows come from Lighthouse, Chrome's page-audit tool, and bytes are gzip level 9 of the app's script and page (gzip and brotli are two ways of compressing files for the web).

Each speed row has <Fact name="benchmark.speedRuns" /> samples for each library (<Fact name="benchmark.selectRuns" /> for select row), each memory row <Fact name="benchmark.memoryRuns" />, and the startup rows <Fact name="benchmark.startupRuns" /> Lighthouse runs and <Fact name="benchmark.firstPaintRuns" /> first-paint loads. The official runner takes 15 samples per speed row. Runs are interleaved (sample 1 of every app, then sample 2, with the order rotated), so drift and heat reach every app alike.

<BlogVisual id="benchmark.chain" />

## What machine and conditions produced the numbers?

| | The stored run |
| :-- | :-- |
| Processor | <Fact name="benchmark.cpu" />, <Fact name="benchmark.cores" /> cores, <Fact name="benchmark.memoryGB" /> GB of memory |
| Operating system | <Fact name="benchmark.os" /> |
| Node.js | <Fact name="benchmark.nodeVersion" /> |
| Chrome | <Fact name="benchmark.chromeVersion" />, in a visible window |
| React | <Fact name="benchmark.reactVersion" /> (Recoil's app: <Fact name="benchmark.react18Version" />) |
| Processor in use by other programs before the run | <Fact name="benchmark.processorAtStart" /> |
| Power | <Fact name="benchmark.power" />, for every benchmark |
| Frames a second given to Chrome's window | <Fact name="benchmark.framesPerSecond" />, throughout |

Chrome was not headless. A headless Chrome paints on a fixed 60 Hz clock and every short operation waits for it, which the repository's README measured at 2 to 6 milliseconds of extra time per row, with wider spread than a window's. The run recorded that other programs used <Fact name="benchmark.processorAtStart" /> of the processor before Chrome started, that the machine was on AC power for every benchmark, and that Chrome's window was given <Fact name="benchmark.framesPerSecond" /> frames a second throughout. The stored Chrome run took <Fact name="benchmark.wallClock" /> seconds.

## What are the results?

Rocket State has the lowest mean on every speed row. Here are all of them, for every library, as the stored report prints them. Lower is better, and each cell is the mean in milliseconds with its 95% confidence interval.

<BlogVisual id="benchmark.speedTable" />

The report turns each pairing into a verdict with one rule, fixed in `benchmarks/generate-report.mjs`. A difference of 1% or less is a tie, in either direction. Otherwise Rocket State is "ahead" only if its mean is lower and the two 95% intervals do not overlap; if they overlap it is "ahead (within noise)"; the same logic gives "behind". This is the rule's core (the code takes a list of libraries to beat; for the pairings in the tables above it is given one at a time):

```js
// benchmarks/generate-report.mjs (excerpt)
if (Math.abs(rocket.mean - best.mean) <= 0.01 * best.mean) {
  return { verdict: 'tied', ratio };
}
const lowerThanBoth = legends.every((legend) => rocket.mean < legend.mean);
if (lowerThanBoth) {
  const anyOverlap = legends.some((legend) => overlaps(rocket, legend));
  return { verdict: anyOverlap ? 'ahead (within noise)' : 'ahead', ratio };
}
return { verdict: overlaps(rocket, best) ? 'behind (within noise)' : 'behind', ratio };
```

Read against each of the <Fact name="bench.libraries" /> other libraries:

- **Every speed row is ahead or tied.** On swap rows Rocket State is tied with Jotai, Redux and Recoil; on the other eight speed rows it is ahead of every library.
- **The widest leads** are create many rows (<Fact name="benchmark.create10kRocket" /> ms against <Fact name="benchmark.create10kNext" /> ms for <Fact name="benchmark.create10kNextName" />, the next lowest) and the memory rows, where Rocket State's run memory with 1,000 rows is <Fact name="benchmark.runMemoryRocket" /> MB against <Fact name="benchmark.runMemoryNext" /> MB (<Fact name="benchmark.runMemoryNextName" />). Select row is the widest speed lead over the libraries that subscribe each row separately: Jotai and Valtio take about <Fact name="benchmark.selectJotaiRatio" /> and <Fact name="benchmark.selectValtioRatio" /> times as long.
- **The narrowest leads** are on swap rows, remove row, partial update and clear rows, where the closest library on each row (Jotai or MobX) is within about <Fact name="benchmark.narrowGapMin" /> to <Fact name="benchmark.narrowGapMax" /> of Rocket State.

The verdict count includes ties as well as leads, so read the margins, not only the verdicts.

<BlogFigure caption="The widest lead and the narrowest: create many rows, where Rocket State finishes far ahead, and swap rows, where several libraries finish together within the tie." wide>
  <BenchRaces :tests="[
    ['07_create10k', 'Create 10,000 rows'],
    ['05_swap1k', 'Swap two rows of 1,000'],
  ]" />
</BlogFigure>

## Where is Rocket State not ahead?

Mostly on bytes and on the rows that follow bytes. Another library has a lower mean on these rows, and the report lists them without softening:

- **Startup.** Consistently interactive, script bootup time, main-thread work, and first paint. Two follow bundle size, not library speed: consistently interactive moves in steps of about 150 milliseconds with the script's uncompressed size, and first paint includes the server's time to brotli-compress the bundle. Script bootup and main-thread work are a few milliseconds from <Fact name="benchmark.startupRuns" /> runs each, with intervals wider than most differences between libraries.
- **Bytes.** Total kilobyte weight and the uncompressed and brotli sizes, where Rocket State is heavier than Legend-State, Zustand, Jotai, Valtio, Redux and Recoil (on React 18), lighter than MobX, and level with Redux Toolkit.
- **Ready memory** (the page before any row exists): Zustand's mean is lower by about <Fact name="benchmark.readyMemoryZustand" />. Legend-State and Jotai are lower by less than 1%, which the rule counts as a tie.

<BlogVisual id="benchmark.scorecard" />

The cleanest single figure for size is what each library adds to the same app: the gzip size of its benchmark app minus the plain React app. Rocket State adds <AddedSize /> (<Fact name="benchmark.addedBytes" /> B), the <Fact name="benchmark.addedRank" /> smallest of <Fact name="benchmark.addedEntries" /> entries. Zustand adds <Fact name="benchmark.zustandAdded" /> B; Redux, Valtio, Jotai and Legend-State 2.x add less than Rocket State, and Redux Toolkit, Legend-State v3, MobX and Recoil add more. The bytes are the engine: per-field tracking, computed values and the React bindings. You ship only the entry points you import, and each is held to a gzip limit (core: <Fact name="size.rocket-state" />).

## How much of the difference is noise?

Inside one session, little for most rows, and more than the interval suggests across sessions. The stored file keeps every raw sample, so you can check this yourself (`benchmarks/krausest/results.json`; the article's reader of it, `read-results.mjs`, prints the mean, median, standard deviation, minimum and maximum of every speed row).

- **Within the session.** Each cell in the results tables carries its own 95% interval, which narrows with the square root of the sample count. Select row, the shortest operation, has a standard deviation of <Fact name="benchmark.selectStddev" /> ms around a mean of <Fact name="benchmark.selectMean" /> ms.
- **The largest gap does not depend on spread.** On create many rows, the slowest of Rocket State's samples (<Fact name="benchmark.slowestRocket" /> ms) is faster than the fastest sample of every other app (<Fact name="benchmark.fastestOther" /> ms, <Fact name="benchmark.fastestOtherName" />).
- **Between sessions.** The 95% interval describes how well one session knows its own mean. It does not cover a second session. The repository's README records an earlier session of the same Zustand app. Compared with the stored run, the means differ by <Fact name="benchmark.betweenSteadyMin" /> to <Fact name="benchmark.betweenSteadyMax" /> on create, partial update, append and clear rows, by <Fact name="benchmark.betweenSelect" /> on select row and by <Fact name="benchmark.betweenRemove" /> on remove row, against intervals under <Fact name="benchmark.betweenInterval" />. Library versions may differ between the two sessions, so treat that as an indication, not a measurement of repeatability. A lead of a few percent on a short row is within what a second session could move.
- **A fixed tie rule.** The 1% tie is a choice we made. Under it, <Fact name="benchmark.ties" /> of <Fact name="benchmark.pairings" /> pairings are ties; a different threshold would move some of them.

<BlogVisual id="benchmark.strip" />

## What do the micro-benchmarks add?

They add engine-level detail, against Legend-State only. The report also runs Vitest micro-benchmarks of the core engine and of React lists in jsdom (a test environment that imitates a browser without drawing anything), for Rocket State against Legend-State 2.x and v3; the other libraries are not in them. Rocket State is faster than both Legend-State versions in every row, from <Fact name="benchmark.microMin" /> to <Fact name="benchmark.microMax" />, and some jsdom list columns are within noise. jsdom has no layout or paint, so the report itself calls the real-Chrome scorecard the authoritative React comparison. Treat these as a map of where two engines differ, not a second proof.

## What does this benchmark not show?

It does not show how your app behaves. Read the following before you quote any row.

- **One synthetic app.** A table of random rows, six buttons, no routing, no network, no forms, no animation. The benchmark rewards a library that makes list rows cheap, and Rocket State's list component is designed so that rows need no subscription each.
- **One machine, one Chrome, one React.** Absolute numbers will differ on other hardware, and nothing here was measured on a phone. We did not extrapolate to mobile or to production.
- **Not the official results.** The official site and Legend-State's page show different absolute numbers: other versions, other hardware, and the WebDriver-based runner with its own trace parser. Compare bars with each other, not with numbers there. The official benchmark has also allowed only keyed implementations (each list row carries an identity, so a changed list moves rows instead of rewriting them) since its Chrome 156 run; the apps in the tables here are all keyed.
- **Apps are idiomatic, not identical.** The Rocket State and Legend-State apps keep the selection on each row and mirror each other line for line; the Zustand, Redux, Jotai and Recoil apps keep a separate selected id and re-derive it per row. Each follows its library's own recommended pattern, which is the point, but it means the comparison is between recommended patterns and not between libraries doing literally the same steps.
- **No instrumentation test.** Rocket State can report each change to a coding agent's session or to Redux DevTools once you turn that on in development. The benchmark apps never turn it on, so no row measures the cost of reporting. The architecture document says each report call is a single comparison when the bridge is off; that is a design statement, not a measurement.
- **Not every metric is in the official runner.** Two memory rows (update memory and 10,000-row memory) are switched off in the official runner and kept here because Legend-State's page shows them. According to a check recorded in the repository (`benchmarks/print-comparison.mjs`), the official results page also does not publish consistently interactive, script bootup, main-thread work or total byte weight.
- **Averages hide your tail.** Means and intervals do not say how a library behaves during garbage collection, on a slow device or under a long list of unrelated updates.

## When is your current state library enough?

Most of the time. If your app is not slow, a library's rank in this table is not your problem. Zustand adds the fewest bytes of the libraries measured. [Redux's own page](https://redux.js.org/) says it works with any UI layer and has a large ecosystem of addons. [MobX](https://mobx.js.org/README.html) tracks what your code reads and updates only what depends on it. [Jotai](https://jotai.org/) builds state from small atoms and optimizes renders by atom dependency. [Legend-State](https://www.legendapp.com/open-source/state/v3/intro/introduction/) offers the same fine-grained reading as Rocket State with a sync engine. On swap rows, remove row, partial update and clear rows, the closest libraries are within a few percent of one another in this app. If a profile of your own app points at list rendering or at many components waking for one change, then a fine-grained design may be worth a trial on one screen. And if what you need is for a coding agent to read your state, you do not need to change library at all: the same project's MCP server reads Redux, Zustand, MobX and the others through adapters.

## How can you reproduce this?

You can run all of it on your own machine with a local Chrome, the display on and the window uncovered. We did not re-run it for this article, so these are the repository's documented commands, not output produced here.

```sh
git clone https://github.com/rocket-state-labs/rocket-state.git && cd rocket-state
pnpm install
KRAUSEST_CPU_RUNS=240 pnpm bench:report   # speed rows at 240 samples (select row 250), as in the stored run
pnpm bench:table                          # prints the win / tie / loss table from the stored results
```

Without `KRAUSEST_CPU_RUNS` the runner takes the official 15 samples per speed row: quicker, with wider intervals. The flags `--apps` and `--benchmarks` limit a run to one library or one row. Keep the machine on AC power with nothing else running; the run records load and power source for every benchmark, and the table says so when they were not clean.

If you think an app is not written the way its library recommends, open an issue on the repository with the code.

The full tables, the environment and every fairness rule are on [the full benchmark report](/why/report), and the same results as races are on [Speed, memory and startup](/why/speed). Start there, then run the one row your own app depends on.

_Related reading:_ [Rocket State vs. Zustand: Performance, Developer Experience and AI Debugging](/blog/rocket-state-vs-zustand), [Rocket State vs. Legend-State: A Deep Dive Into Fine-Grained Reactivity](/blog/rocket-state-vs-legend-state), [React State Management Without Unnecessary Re-Renders](/blog/react-state-without-unnecessary-re-renders) and [How We Test Rocket State Against Over 1,100 State Library Releases](/blog/how-we-test-every-state-library-release).
