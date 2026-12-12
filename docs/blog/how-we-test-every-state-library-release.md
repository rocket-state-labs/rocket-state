---
title: How We Test Every State Library Release, and What It Proves
description: Every release of 11 state libraries and every stable React, each installed alone in a container with no network, then tested. How it works and what it proves.
date: 2026-12-11
author: rocket-state-team
topic: engineering
keywords:
  - compatibility testing
  - CI
  - npm
  - React
  - Zustand
  - adapters
  - containers
  - open source
takeaways:
  - Each release that can be installed is installed alone, in a container that has no network while its code runs, and put through the adapter's own tests; the exit status decides the result.
  - The counts are releases that passed one line's tests, one library at a time. They do not count pairs of libraries or React versions, and they are not a production guarantee.
  - Releases that cannot be installed or imported are named in a list with the reason, so a gap in the record is explained and not hidden.
  - A daily workflow tests new releases within a cap per line, a failure opens an issue and is retried every day, and a maintainer merges every change to the record.
  - A test run that passes can still have exercised the wrong copy of a library. In our own replay, one resolver walked up to a newer Zustand in a parent folder. A fresh container with nothing above it is the design answer.
faq:
  - question: Are pre-releases tested?
    answer: Only where a line is made of them. Legend-State 3 has no stable release, so its alpha, beta and next releases are tested, in that order. React's pre-releases (canary, beta, release candidates) are skipped by the daily check.
  - question: Why is XState 4 not in the record?
    answer: The adapter reads XState's inspection API, which XState 5 introduced, so the line starts at XState 5.0.0. An XState 4 actor can be reported through reportStore() with actor.subscribe, which is outside this record.
  - question: Can the check be run on a developer's own machine?
    answer: Yes. CONTRIBUTING.md describes test-releases.ts, which tests releases in Docker containers and appends results to a file, and record-results.ts, which records the passes. It runs code from releases nobody has reviewed, so keep the containers on.
order: 9
---

An app keeps what it remembers in a state library: Redux, Zustand, MobX and others. Rocket State's adapters are small pieces of code that read those libraries' stores, so that a coding agent can see what changed in an app. The problem is that the libraries keep publishing. A test run on the day an adapter was written says little about the release that came out this morning.

So we test releases, not a sample of them. Every published release of each library that can be installed, from the oldest the adapter supports, is put in a container alone and run against that adapter's tests. The same goes for every stable React from 16.8.0. The record holds <Fact name="releases.redux,redux-toolkit,zustand,mobx,valtio,jotai,recoil,legend-state-2,legend-state-3,xstate,xstate-store,tanstack-query" /> library releases and <Fact name="releases.react" /> React releases.

"Tested" has a narrow meaning: the adapter's own test files passed on that release, one library at a time. It is not every combination, and it is not a promise about your production app. We build Rocket State, so this is our own CI described by us. The files are public and linked throughout.

## What do the two counts actually count?

The counts are the number of releases that passed their line's tests, and nothing more. A line is one library and one series of versions. The record, `compatibility/verified.json`, has <Fact name="testing.lineCount" /> lines: React, plus <Fact name="testing.adapterLineCount" /> adapter lines for <Fact name="testing.adapterLibraryCount" /> libraries (Legend-State is two lines: its stable releases 1 and 2, and its pre-releases of version 3).

Each line maps a version to the day it was recorded. Rendered from that file, the site's page shows one mark per release:

<BlogFigure caption="Every release in the record, one mark per release: the adapters' libraries, then React's stable releases. The newest of each is lit, and the releases that also run on every pull request carry a dot." wide>
  <VerifiedReleases compact />
  <VerifiedReleases lines="react" compact />
</BlogFigure>

Three things the numbers are not:

- **Not every release that exists.** When we wrote this, npm listed <Fact name="testing.reactOnNpm" /> versions of the `react` package, <Fact name="testing.reactPreReleases" /> of them pre-releases (canary, experimental and release candidates; the listing is kept unchanged beside this article). A line follows an anchored version pattern, so a stable line never takes a pre-release. Legend-State 3 has no stable release yet, so its `alpha`, `beta` and `next` releases are its line, in that order.
- **Not a count of combinations.** The adapter lines run the adapter's tests with one library release installed at a time. React's line runs the library's whole suite on one React release at a time. The two sets are never multiplied into pairs.
- **Not releases of Rocket State.** They are releases of other people's libraries, and of React, that Rocket State's code was tried against.

## Why is testing every release of a state library hard?

The hard part is not running a test many times. It is that a release of someone else's package can break in ways that have nothing to do with your code, and that one word, "release", covers a package that cannot be imported at all and one that behaves differently in a single corner.

The repository records both kinds. Some releases were published broken: Zustand 1.0.5 names a main file the package does not hold, and the same kind of fault is listed for XState Store 3.17.4 and two TanStack Query releases. Valtio 1.1.1, 1.1.2, 1.1.3 and 1.2.0 ship an ES module build that Node cannot load. Other releases load but behave differently on purpose. The Zustand page lists, version by version, when `devtools`, `persist` and `getInitialState()` arrived and which releases hand a middleware no store. The tests therefore ask what the installed release has before they assert on it.

Version order is a trap of its own. Semantic versioning puts `3.0.0-beta.9` before `3.0.0-beta.48`, because numeric identifiers compare as numbers, and puts every pre-release before its release ([semver.org, item 11](https://semver.org/)). A string sort gets that wrong. The engine parses every version, compares digit strings exactly, and refuses anything that is not a version before it reaches a command line.

Finally there is trust. A release is code someone else wrote, and the check runs it as soon as it is published. That shaped the design more than anything else.

## How is a single release tested?

One release goes through three containers after a baseline is built once per run, and only an exit status comes back out. This is the order the engine, `.github/scripts/compatibility/`, follows:

1. **Plan.** Ask npm which versions each package has published, and keep those inside the line's pattern and not older than its `minimum`. Drop the ones in `excluded` and the ones already in the record. Sort newest first and cut at a cap: <Fact name="testing.reactCap" /> for React and <Fact name="testing.adapterCap" /> for each adapter line.
2. **Baseline, once per run.** The repository at the tested commit goes into a Docker volume, and its locked dependencies are installed there.
3. **Copy.** The baseline is copied into a fresh volume for this release. No network.
4. **Install.** `pnpm add -D --ignore-scripts` of that release, then a check that `node_modules` holds exactly that name and version. Network on, but no code of the release runs: install scripts are off.
5. **Test.** The line's test command. No network at all, and this is the only step that runs the release.
6. **Read the exit status.** Zero is `passed`, anything else is `failed`, a release that could not be installed is `skipped` and tried again next time, and a container that never ends fails. The volume is deleted.

Every container runs as the image's unprivileged `node` user with every capability dropped and `no-new-privileges`, on `node:26-slim` with the repository's own pnpm. The install step is limited to <Fact name="testing.installMinutes" /> minutes and the test step to <Fact name="testing.testMinutes" /> minutes.

The test command is the adapter's own test files. For Zustand it is the one in `lines.ts`:

```text
pnpm exec vitest run --no-fsModuleCache tests/adapters.zustand
```

`--no-fsModuleCache` keeps one release's compiled files from being served to the next. For React the command is `pnpm test:coverage`: the whole suite, with its <Fact name="testing.coverage" /> percent thresholds, on that React.

A second job reads the result. The first job, `test`, can only read the repository and holds no token. The second, `report`, holds the write permissions, installs nothing and runs no test. It recomputes the run's plan from the same commit, and keeps a result only if the line, the version and the outcome are ones it expected. That way a release that lies about its own result can lie only about itself.

<BlogVisual id="testing.jobs" />

<BlogVisual id="testing.containers" />

## How are React versions covered?

React's line is the whole library, tested on every stable React from 16.8.0, the first with hooks. <Fact name="testing.react16" />, <Fact name="testing.react17" />, <Fact name="testing.react18" /> and <Fact name="testing.react19" /> releases of React 16, 17, 18 and 19 have each run the suite with its coverage thresholds in a container of their own.

The library's React code stays within public APIs for this reason: React is an optional peer dependency (`>=16.8.0`), the bindings use the classic JSX runtime because 16.8 has no `react/jsx-runtime`, and on React 16.8 and 17, which lack `useSyncExternalStore`, a few lines of the library's own do the same job. Pre-releases of React are not tested. The adapter for React's own hooks lives in that same suite, so it is tested on every one of those releases.

Two limits on the matrix. React 19 is the only version the React Compiler checks use, and the compiler's older-React runtime package is not tested. And the adapters for Redux, Zustand and the rest run on the React the repository has locked, apart from Recoil, whose adapter's tests load React 18 because Recoil does not run on 19.

## What runs on every pull request, and what runs every day?

A small pinned set runs on every pull request, and the back catalogue and each new release run daily. They use the same install and the same test command, on purpose.

On a pull request, `ci.yml` runs the whole suite on React 16.8.0, 17.0.2, 18.3.1 and 19.0.0, and one job per pinned release of each library. The pins span each library's major versions and the releases where its behaviour changed. For Jotai, the source says why: 2.0.0 and 2.8.4 are the first and last that write a `status` on an async atom's promise, and 2.9.0 and 2.9.3 the first and last that hand an async atom one promise for all its requests. The pinned list is <Fact name="testing.pinnedAdapters" /> jobs plus <Fact name="testing.pinnedReact" /> React jobs. A test fails the build when `supported-versions.ts` and the `ci.yml` matrices disagree.

Here is the real run of that matrix on the commit that put the adapters on `main` (2ae9477), read from GitHub with `gh run view` and kept unchanged beside this article as a record of that run:

<<< @/.vitepress/theme/blog/articles/how-we-test-every-state-library-release/captured/ci-run.txt

<BlogVisual id="testing.ciRun" />

The daily workflows run the rest. React's runs at <Fact name="testing.reactSchedule" /> and the adapters' at <Fact name="testing.adapterSchedule" />, each testing at most the cap per line, newest first, and no longer starting new releases after <Fact name="testing.stopAfterMinutes" /> minutes, so what finished is still recorded. GitHub documents that a scheduled run can be delayed under load and runs only from the default branch ([GitHub Docs](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows)). So new releases are tested daily, within the caps, with that margin.

## What happens when a release fails, or cannot be tested?

A pass is proposed to a human, and a failure is an issue that is retried until it passes or is excluded. There are three outcomes and three responses:

| Outcome of a release | What the workflow does |
| :-- | :-- |
| `passed` | It is added to `verified.json` and the README tables in one commit on a review branch, in a pull request. Only a maintainer merges it. |
| `failed` | An issue titled `Compatibility failure with <library> <version>` is opened by the workflow's account, once. The release is tested again every day, and the pass that follows closes the issue. |
| `skipped` (could not be installed) | Nothing is recorded. It is tried again on the next run. |

A run opens at most <Fact name="testing.failureIssues" /> issues and lists the others in one summary issue, so a bad day cannot flood the tracker. If a release should not be supported at all, it goes into `excluded` with the reason, and the daily check stops testing it. This is the list the mechanism produced:

| Release | Reason recorded in the source |
| :-- | :-- |
| Zustand 1.0.5 | Published without its files: `main` names a file the package does not hold |
| Valtio 1.1.1, 1.1.2, 1.1.3, 1.2.0 | Its ES module build imports names from proxy-compare 2.0.1, which is CommonJS only: Node cannot import `valtio/vanilla` from it |
| XState Store 3.17.4 | Published broken: `dist/xstate-store.cjs.mjs` imports a file the package does not hold |
| TanStack Query 4.39.0 | Published with its type declarations only: no JavaScript in `build/lib` |
| TanStack Query 5.94.4 | Published without its build: the package holds `src/` and no `build/` |

That is <Fact name="testing.excluded" /> releases, each with a reason a maintainer can check against the package on npm. Each library's public page lists its own exclusions and what changed between its versions, for example the [Zustand releases page](/libraries/zustand/releases). For the stories behind them, and what they taught us about building developer tools, read [What 1,000+ state management library releases taught us about building developer tools](/blog/what-testing-every-release-taught-us).

## How do the counts and the dates add up?

Each count is the number of keys in one line of `verified.json`, and each date is the day a release was recorded, not the day it was published. The back catalogue was run through the engine and recorded together, and new releases are added as they appear.

The record equals what the registry lists inside each line's series, with the excluded releases removed. We checked that by running the repository's own planner read-only against the registry, and kept its output unchanged beside this article: for every line it reported nothing new, and the number of releases in the series was <Fact name="testing.inSeries" />, the same as the record's. The plan step is the one in the list above, so the check and the daily workflow ask the same question.

The workflows are the whole of the operation: the plan, the containers, the exit statuses, the report job, the pull request or the issue. Each part of the failure path (the plan, the validation of results, the container arguments, the limit on issues, the review-branch rules) has unit tests in the repository.

## Can you reproduce a representative test?

Yes. For any pinned release, from a checkout: `node .github/scripts/compatibility/run-pinned.ts --line zustand --version 4.5.7`. That installs the release as the daily check does and runs the line's tests. It needs pnpm and the network, and we did not run it. What we ran is the same test command against Zustand versions already in a copy of the repository, with no install; the table reads the record of that run, kept unchanged beside this article:

| Zustand | Pinned on every PR | Test files | Tests passed | Tests skipped | Exit |
| :-- | :-- | :-- | :-- | :-- | :-- |
| 3.4.0 | <Fact name="testing.sweep.3.4.0.pinned" /> | <Fact name="testing.sweep.3.4.0.files" /> | <Fact name="testing.sweep.3.4.0.passed" /> | <Fact name="testing.sweep.3.4.0.skipped" /> | <Fact name="testing.sweep.3.4.0.exit" /> |
| 3.5.3 | <Fact name="testing.sweep.3.5.3.pinned" /> | <Fact name="testing.sweep.3.5.3.files" /> | <Fact name="testing.sweep.3.5.3.passed" /> | <Fact name="testing.sweep.3.5.3.skipped" /> | <Fact name="testing.sweep.3.5.3.exit" /> |
| 3.7.2 | <Fact name="testing.sweep.3.7.2.pinned" /> | <Fact name="testing.sweep.3.7.2.files" /> | <Fact name="testing.sweep.3.7.2.passed" /> | <Fact name="testing.sweep.3.7.2.skipped" /> | <Fact name="testing.sweep.3.7.2.exit" /> |
| 4.2.0 | <Fact name="testing.sweep.4.2.0.pinned" /> | <Fact name="testing.sweep.4.2.0.files" /> | <Fact name="testing.sweep.4.2.0.passed" /> | <Fact name="testing.sweep.4.2.0.skipped" /> | <Fact name="testing.sweep.4.2.0.exit" /> |
| 4.5.7 | <Fact name="testing.sweep.4.5.7.pinned" /> | <Fact name="testing.sweep.4.5.7.files" /> | <Fact name="testing.sweep.4.5.7.passed" /> | <Fact name="testing.sweep.4.5.7.skipped" /> | <Fact name="testing.sweep.4.5.7.exit" /> |
| 5.1.0 | <Fact name="testing.sweep.5.1.0.pinned" /> | <Fact name="testing.sweep.5.1.0.files" /> | <Fact name="testing.sweep.5.1.0.passed" /> | <Fact name="testing.sweep.5.1.0.skipped" /> | <Fact name="testing.sweep.5.1.0.exit" /> |

<BlogVisual id="testing.sweep" />

The same <Fact name="testing.sweepTests" /> tests are on every row. A test that needs a feature the release lacks asks first ("is Zustand 4.5 or later") and skips, so a skip means the release does not have the thing. We left out 0.0.1 to 3.2.0 on purpose, and the reason is the most useful finding of the exercise. Our first run of those "passed" except 3.0.0 and 3.2.0, which failed one immer test, and none of it was about those releases: Vite's resolver, asked for `zustand/vanilla` (Zustand did not have it before 3) or `zustand/middleware/immer` (not before 4), found a Zustand 5.1.0 in a parent folder of our scratch copy and used that. We confirmed it by asking the resolver where each file the tests load resolves; the old releases resolved outside their own folder, and releases with an `exports` field refused the missing path instead. A plain Node import shows the 1.0.5 story directly: `ERR_MODULE_NOT_FOUND`, where 1.0.7 imports. That is why each release gets a fresh volume with nothing above it, why the engine checks that `node_modules` holds exactly the version asked for, and why a green run reads as "the tests passed", not "the release works". A broken publish like 1.0.5 is excluded because a person read why, not because a test turned red.

## What does a passing release not tell you?

A pass says the adapter's tests held on one release of one library, installed on its own, on the day it was recorded. It says no more than that.

- **No combinations.** The record does not cover a library release together with a React release, or two libraries together. We have not tested every possible pairing, and we do not claim to.
- **The adapter's tests, not your app.** The tests check what the adapter reports for the stores they build. Your app's plugins, middleware and build settings are yours. The agent tooling is for development, and a production build behind a build-time check carries nothing that sends.
- **A state library's own changes still matter.** The docs list where behaviour differs by version, for example that a Zustand write made through `store.setState()` has no action name before 3.6.6. The adapters and the native engine do not report the same things, and this record concerns the adapters.
- **Not a statement that a release's code is safe.** The containers make the check safer, and the architecture notes ("Each candidate runs in containers") say what a release's code can still do inside one.
- **XState 4 is outside the record.** The adapter reads XState's inspection API, which XState 5 introduced. An XState 4 actor is reported through `reportStore()`.

## When are your current tools enough?

If your app is on one release of one library, locked in your lockfile, your own test suite against that lockfile is the check that matters. A record like ours helps when you upgrade, or when you maintain a tool that has to work across the versions your users happen to be on.

Other projects work on the neighbouring problem, and we read two of them in full to see how. [Jotai's "Test Multiple Versions" workflow](https://github.com/pmndrs/jotai/blob/main/.github/workflows/test-multiple-versions.yml) runs its tests on every push to `main` and every pull request across ten React versions, a canary and an experimental build among them, with fail-fast off so each version reports on its own. [Storybook's Ecosystem CI post](https://storybook.js.org/blog/storybook-ecosystem-ci/) describes a sandbox project generated for each supported configuration, Storybook installed as a user would install it, a run on every commit, and a public status page where each bar is a daily run. Both test their own project against a matrix of what surrounds it. Ours tests a tool against each release of other people's libraries, which is a different axis and a smaller promise.

## What can you take from this for your own tool?

The method does not depend on Rocket State, and it fits in a short checklist:

1. List every published version with `npm view <package> versions --json`.
2. Keep an anchored pattern per line, a `minimum`, and an `excluded` map where each entry has a reason.
3. Compare versions in semver order, newest first, with a cap per run.
4. Install each release alone, scripts off, in a fresh directory, and check that what is installed is exactly what you asked for.
5. Run the tests with no network, and trust only the exit status.
6. Record passes in a file in the repository, and let a person merge the change.
7. Make a failure an issue, retry it daily, and decide by hand when to exclude.
8. Check that nothing above your test directory can supply a copy of the library.

## Where do you read the reports?

The reports are public pages generated from `compatibility/verified.json`: [Every release of every library, tested](/why/adapter-compatibility) and [React 16.8 to 19](/why/react-compatibility), with a releases page per library under [the libraries directory](/libraries/). To see what an adapter reports for the library you use, read [Keep Your State Library. Give Your AI Superpowers.](/blog/keep-your-state-library). For the speed and size figures, which this record does not cover, read [Benchmarking React State Management](/blog/react-state-management-benchmark). For a walk through three of the libraries, read [How to Give AI Visibility Into MobX, Jotai and Valtio Applications](/blog/mobx-jotai-valtio-ai-visibility).

If a release of your library fails and we have not noticed, the failure workflow opens an issue on its own; if it passes and you see otherwise, open one on the [repository](https://github.com/rocket-state-labs/rocket-state), with the version and the test output.
