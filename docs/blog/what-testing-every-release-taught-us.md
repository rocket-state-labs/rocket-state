---
title: What Testing Every Library Release Taught Us About Tools
description: 'Eight releases that cannot load, a dual-package trap and a test helper that moved: what daily testing of new library releases recorded for us.'
date: 2026-12-11
author: rocket-state-team
topic: engineering
keywords:
  - compatibility testing
  - developer tools
  - semver
  - dual package hazard
  - CI
  - state management
  - open source
takeaways:
  - A published release can be unusable before any of your code runs. Our record names each release left out of testing, with its reason.
  - Behaviour changes at a few release boundaries, so every pull request runs a fixed list of versions chosen around them, and new releases are tested daily, within caps.
  - Two builds of one package can mean two copies in one program, and a tool that keeps state of its own can then report nothing.
  - The test setup drifts too. Where React keeps act(), which React a library can run on, and which tests belong to the site each changed what a compatibility run had to do.
  - A new release of a dependency is code you did not write, so the daily check runs it in a container with no network, in a job that holds no write token.
faq:
  - question: What does "tested" mean for a release?
    answer: It means the adapter's own tests passed on that release, in a container, on the day the record gives. The record covers each library release on its own.
  - question: What happens when a new release fails?
    answer: The daily workflow opens an issue titled "Compatibility failure with", then the library and its version, runs it again every day, and closes the issue when a run passes (docs page "Every release of every library, tested").
  - question: Do you test pre-releases?
    answer: Where a line is made of them. Legend-State 3's alpha, beta and next releases are run because it has no stable release yet, and React's line follows its stable releases.
order: 40
---

Every program is built from other people's code, and that code keeps changing. A tool that sits on a library, such as a plugin, an SDK or an adapter (a small piece of code that lets one tool read another library's data), meets many versions of that library, not the one its author installed. We build adapters that let a coding agent read the state (the information an app remembers) held by libraries such as Redux, Zustand and MobX. So we run each adapter against every release of those libraries from the oldest one it supports that can be installed, and against each new release as it appears, within caps. This is a retrospective by the people who wrote those tests, drawn from the incidents the repository records.

The short answer: the trouble sat in what a release shipped, in a few versions where behaviour moved, in how a package is loaded, and in the test setup.

## What does it mean to test every release of a dependency?

It means a list, a record and a daily check. A scheduled job (we call it a watchdog) lists the published releases of each library from the oldest one supported, compares them with a record, installs each new one on its own in a container, and runs the adapter's tests against it ([how each release is tested](/why/adapter-compatibility#daily)). The record, `compatibility/verified.json`, holds <Fact name="releases.redux,redux-toolkit,zustand,mobx,valtio,jotai,recoil,legend-state-2,legend-state-3,xstate,xstate-store,tanstack-query" /> of them, and <Fact name="releases.react" /> React releases beside them. The machinery is the subject of [How We Test Every State Library Release, and What It Proves](/blog/how-we-test-every-state-library-release).

This is selected lines from the two jobs of one real run, on a day with nothing new, read from its log as we kept it unchanged beside this article:

<<< @/.vitepress/theme/blog/articles/what-testing-every-release-taught-us/captured/watchdog-log.txt

<BlogVisual id="lessons.log" />

## Which releases could not be tested at all?

Some releases cannot be loaded at all. The table of supported versions (`supported-versions.ts`) lists <Fact name="lessons.excluded" />, each with a reason. Its header says why: a release that fails and is not to be supported goes there, because until it does it is tested again every day.

- Zustand 1.0.5 was published without its files: `main` names a file the package does not hold.
- TanStack Query 4.39.0 was published with type declarations and no JavaScript, and 5.94.4 with its sources and no build.
- XState Store 3.17.4's CommonJS entry imports a file the package does not hold.
- Valtio 1.1.1, 1.1.2, 1.1.3 and 1.2.0 import names from `proxy-compare` 2.0.1, which is CommonJS only, so Node cannot import `valtio/vanilla` from them.

<BlogVisual id="lessons.gap" />

For the first three groups the next patch release is in the record (Zustand <Fact name="lessons.zustandNext" />, TanStack Query <Fact name="lessons.tanstack4Next" /> and <Fact name="lessons.tanstack5Next" />, XState Store <Fact name="lessons.xstateStoreNext" />). The lesson: keep a list of releases you decline, with the reason beside each, so a gap reads as a decision.

## Where does behaviour change between versions?

At a few boundaries. The comments in `supported-versions.ts` name some: Zustand 4.2.0 alone hydrates from synchronous storage after the store is created, and MobX 7.0.0 and 7.0.1 read `process.env.NODE_ENV` at every call, which 7.0.2 reads once (the MobX releases page, `docs/libraries/mobx/releases.md`).

TanStack Query changed twice in the same feature. Before <Fact name="lessons.cancelPutBack" /> a cancelled fetch is an `error` action carrying a `CancelledError`; from <Fact name="lessons.cancelPutBack" /> it is a `setState` that puts the query back, and from <Fact name="lessons.cancelInsideCall" /> that happens inside the cancelling call itself (a comment in `supported-versions.ts`; the adapter's `queryActions.ts` handles both). The adapter reports `cancelled` for both.

<BlogVisual id="lessons.eras" />

So every pull request runs <Fact name="lessons.pinned" /> releases, a fixed list ("pinned") spread across each library's major versions and the releases where its behaviour changed. The daily check covers new releases as they come. Pin the edges you know, and let the schedule find the next.

## What breaks when a package ships two builds?

A package that ships both ES modules and CommonJS can end up as two copies in one program. This is the dual package hazard: properties added to one copy are missing from the other ([Node's package examples](https://github.com/nodejs/package-examples/blob/main/guide/07-dual-packages/README.md)).

Valtio shows it in our code. Node gives an `import` one build and a `require` the other, while an `import` of our package is handed its CommonJS build, so the adapter watched proxies with a Valtio that never made them and reported nothing (`ARCHITECTURE.md`, section "Adapters"). Now `reportValtioProxyWith()` takes Valtio's two functions as arguments, and the file Node imports passes in the app's own copy. Our fix was to take the library's functions from the app instead of importing a copy.

## Does the test setup drift too?

Yes, and three records show it.

- **Where `act()` lives.** `tests/helpers/reactAct.ts` says `react` exports React's testing function `act` from 18.3.1 on, and React 16.8.0 to 18.3.0 have it in `react-dom/test-utils` alone. The helper finds it wherever the installed React keeps it.
- **A React the library cannot run on.** Recoil is archived and does not run on React 19, so its adapter's tests load React 18 for it (`tests/adapters.recoil.react18.ts`).
- **Tests of the site, not the library.** <Fact name="lessons.siteTests" /> test files of the React run test the site, and on another React they failed. The watchdog would have opened an issue for every new React, so they now step aside unless the installed React is the one the recordings name.

A compatibility harness has versions of its own. Budget for it.

## What does it cost, and what does it protect against?

It costs runner time. A run tests at most <Fact name="lessons.reactCap" /> new React releases or <Fact name="lessons.adapterCap" /> per adapter line, stops after <Fact name="lessons.stopAfterMinutes" /> minutes, and opens at most <Fact name="lessons.failureIssues" /> failure issues.

<BlogVisual id="lessons.jobs" />

The care is about running code you did not write. Each candidate installs with install scripts off and runs its tests in a container with no network. The job that tests holds read permission only, and the job that writes the issue installs nothing.

One detail the code handles: versions sort as semantic versioning says, so `beta.9` comes before `beta.48` (a comment in `versions.ts`). We ran the comparator against a plain sort:

<<< @/.vitepress/theme/blog/articles/what-testing-every-release-taught-us/captured/version-order.txt

## What does the Azure SDK approach do differently?

The Azure SDK team tests the minimum and maximum of a dependency's range, an approach it takes because testing the full range may not always be feasible as releases accumulate ([Azure SDK blog](https://devblogs.microsoft.com/azure-sdk/testing-semver-dependency-ranges/)). It is a lighter method; ours covers each release in between, which is what finds a single release that cannot load.

What the record covers:

- Passing means the adapter's own tests passed on that release; each library release is tested alone, so the record counts releases, not combinations of libraries.
- Pre-releases of React are skipped, and Recoil is run on React 18 only.
- The failure path is covered by unit tests in the repository: the plan, the validation of results, the limit on issues and the review-branch rules.

## What should you do next?

Read the compatibility report for your library: [every release of every library, tested](/why/adapter-compatibility), and [React 16.8 to 19](/why/react-compatibility). If a release you run is missing or wrong, open an issue. The adapters themselves: [We Built an MCP Server for Every Major React State Library](/blog/mcp-server-for-every-react-state-library). The speed side of the same project: [the benchmark of React state management libraries](/blog/react-state-management-benchmark).
