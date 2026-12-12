# AGENTS.md: contributor guide for Rocket State

This file is for every contributor, human or AI. Read it before changing anything. It holds the
rules; `ARCHITECTURE.md` holds how the engine works and why, and must be read before a change
to `src/`.

## Project Summary

**Rocket State** (`rocket-state`) is a fine-grained reactive state library for
TypeScript and React. State lives in proxy-based **pods** (`pod()`), side effects
and derived work run in auto-tracking **satellites** (`satellite()`), computed pods
resolve glitch-free (diamond dependencies run once), and updates can be batched with
`launchPods()`; a pod is kept in storage with `persist()`: `pod(cart, { persist: persist('cart') })`.
The goal is to match or beat `@legendapp/state` on speed and bundle size
while staying easy to read.

## Subpath Architecture

The package ships eighteen independent entry points: seven of its own, and eleven for the
adapters. Each one is a separate tsup entry and a separate `exports` subpath in `package.json`:

| Import | Source | Purpose |
| :--- | :--- | :--- |
| `rocket-state` | `src/index.ts` | Core engine: `pod`, `refPod`, `satellite`, `liftoff`, `launchPods`, `restorePods`, `origin`, `persist` (persistence, which only an app that calls `persist()` ships; ref pods, which only an app that calls `refPod()` or `useRefPod()` ships), and the types of every pod, those of a `Map` and a `Set` included. **Zero React imports.** |
| `rocket-state/react` | `src/react/` | `usePodValue`, `usePod`, `useRefPod`, `useReducerPod`, `useAsyncPod`, `useSyncedPod`, `useSatellite`, `<Satellite>`, `<Satellite.Each>` (React's `useSyncExternalStore`, or the package's own version of it on React 16.8 and 17) |
| `rocket-state/reducer` | `src/reducer/` | `reducerPod()` with callback-only `dispatch((type) => action)`, structural leaf diffing and middleware |
| `rocket-state/async` | `src/async/` | `asyncPod()` (remembered arguments, `fetch` / `refetch` / `cancel`, only the newest request writes) and `onCancel()` |
| `rocket-state/devtools` | `src/devtools/` | Redux DevTools integration and the MCP sender (`rocketStateReduxDevTools`), and `broadcast()`, an event of the app's own for both, which an app ships without the bridge when it enables the bridge in development only |
| `rocket-state/collections` | `src/collections/` | `enableMapsAndSets()` and nothing else at run time: the switch that makes the pod of a `Map` or a `Set` a pod of its entries, in an entry of its own so that the core entry's size row stays the core's |
| `rocket-state/collections/react` | `src/collections/react/` | `enableMapsAndSets()` for a React app that shows a `Map` or a `Set` in `<Satellite.Each>`: it calls the one of `rocket-state/collections` and registers the rows of `<Satellite.Each>` over a `Map` or a `Set`. It imports React and the React bindings' modules (`react` and `react-dom` external, as for every entry), so it shares chunks with `rocket-state/react` |
| `rocket-state/adapters` | `src/adapters/` | `rocketStateMcp`: the switch of an app that keeps its state in other libraries and has no pods, that app's `broadcast()`, and `reportStore()`, for any store that has a `subscribe` and a `getSnapshot`. It starts the MCP session with the sender alone, **none of the engine**. An app that has pods as well uses `rocketStateReduxDevTools.enable({ mcp })`, and the adapters report to that session |
| `rocket-state/adapters/redux`, `/zustand`, `/mobx`, `/valtio`, `/jotai`, `/recoil`, `/legend-state`, `/xstate`, `/react`, `/tanstack-query` | `src/adapters/<library>/` | One adapter per library (Redux and Redux Toolkit, Zustand, MobX, Valtio, Jotai, Recoil, Legend-State 1, 2 and 3, XState 5 and XState Store, React's `useState` / `useReducer` / `useMemo`, and TanStack Query 4 and 5): it reports that library's state to the MCP session that is on, as a labelled pod is reported. None reaches the engine. MobX, Valtio and Recoil are imported by their adapters (optional peer dependencies, `external`); the others are handed the store |

Rules that keep the architecture intact:

Rules that keep the architecture intact (each with its reason in `ARCHITECTURE.md`, "Subpath
Architecture"):

- The core (`src/*.ts` outside the subpath folders) must **never** import `react` or
  `react-dom`. `"sideEffects": false` depends on it.
- `react` and `react-dom` are `external` in tsup and must never be bundled, and so are the
  three libraries an adapter imports (`mobx`, `valtio`, `recoil`: optional peer dependencies).
  The package has **no runtime dependency**: do not add one.
- React support spans **16.8.0 through 19.x**. JSX uses the **classic** runtime
  (`"jsx": "react"`, `React.createElement`). Never touch React private internals.
- **An adapter never imports the engine, and uses no name the build shortens as the name of a
  property** (`tests/dist/adaptersStripped.mjs`, `tests/adapters.names.test.ts`). **One MCP
  session per program:** the bridge and the adapters report to the same one.
- **One copy of the engine per program.** Every entry of `exports` resolves so that an `import`
  and a `require` reach the same build; `tests/dist/packaging.mjs` checks it.
- **Adding a subpath** touches a dozen files together (`tsup.config.ts`, the `exports` map,
  `typesVersions`, `.size-limit.json`, the lists of entries that tools read): the full list is
  in `ARCHITECTURE.md`.
- **No source maps are published, and `dist/` is not minified.** A stack trace and a debugger
  show `dist/`: keep it readable.
- The package ships one command, `rocket-state` (`dist/cli.js`: `mcp` and `skills`), built by
  `tsup.cli.config.ts` without the shortened property names. Nothing in `src/mcp/` is
  importable by an app.

## Architecture

`ARCHITECTURE.md` describes how the engine actually works: the invariants, what each costs, and
what was tried and not kept. Tests and new code must agree with it, and a change that alters an
invariant updates it in the same commit. Its sections:

- Subpath Architecture, Bundle-size rule of thumb
- Values are immutable snapshots (copy-on-write)
- The node tree (handles, computed pods, ref pods, the pods of a `Map` and a `Set`, persistence)
- Tracking, batching, glitch-freedom; Registry & restore
- React bindings (stores, uncommitted renders, hydration, `<Satellite.Each>`)
- Async pods; DevTools instrumentation; The MCP server; Adapters; Skills for coding agents
- Origin; Reducer pods; Values that contain themselves; Randomized tests
- Internal module graph; The benchmark harness; The docs site; Release compatibility checks

## Bundle Size

Every entry has a gzip limit in `.size-limit.json`, checked by `pnpm size`. The limits are set
just above what was measured, so nearly any addition goes over one: measure before and after,
and do not raise a limit without a maintainer's decision.

| Row | Limit |
| :--- | :--- |
| core (`rocket-state`) | 6.35 kB |
| core without `persist` (`pod`, `satellite`, `liftoff`, `launchPods`, `restorePods`, `origin`) | 4.95 kB |
| react (`rocket-state/react`) | 11.9 kB |
| reducer (`rocket-state/reducer`) | 4.9 kB |
| async (`rocket-state/async`) | 5.65 kB |
| devtools alone | 4.1 kB |
| core + devtools | 8.0 kB |
| collections (`rocket-state/collections`) | 7.1 kB |
| collections + react rows (`rocket-state/collections/react`) | 10.25 kB |
| adapters: the switch, `broadcast` and `reportStore` (`rocket-state/adapters`), with the sender | 3.65 kB |
| adapters: `redux` | 1.5 kB |
| adapters: `zustand` | 1.05 kB |
| adapters: `mobx` | 2.0 kB |
| adapters: `valtio` | 0.9 kB |
| adapters: `jotai` | 2.1 kB |
| adapters: `recoil` | 1.85 kB |
| adapters: `legend-state` | 1.0 kB |
| adapters: `xstate` | 2.0 kB |
| adapters: `react` | 2.65 kB |
| adapters: `tanstack-query` | 2.5 kB |

- Method and property names survive minification; function and variable names do not. Internal
  helpers are therefore module functions that take the node as their first argument, not
  private methods.
- The published build shortens the engine's **internal** property names
  (`INTERNAL_PROPERTY_NAMES` in `tsup.config.ts`). A name may be on that list only if it is used
  nowhere in the public API and is never a property of something from outside. Give a new
  internal field a distinctive name (`rowsToRender`, not `rows`) before adding it.
  `pnpm test:dist` and `pnpm test:shortnames` protect this.
- A feature most apps do not use must cost them nothing: it is reached through an import of
  its own (`persist()`, `refPod()`, `enableMapsAndSets()`, `broadcast()`), and a test in
  `tests/dist/` proves an app without it ships none of it.

The details, and what each limit was raised for, are in `ARCHITECTURE.md`, "Bundle-size rule of
thumb".

## Readability Rules

Optimise for immediate human readability over cleverness. A developer opening any
file should understand how the reactive graph works in under two minutes.
The source files themselves are the standard to match.

1. **Descriptive names only.** No single-letter or abbreviated variables (`n`, `t`,
   `fn`, `cb`, `p`, `v`) outside tiny array callbacks. Use domain nouns:
   `podNode`, `subscriber`, `previousValue`, `nextValue`, `activeSubscriber`,
   `pendingSubscribers`.
2. **Flat, linear control flow.** Prefer early `return` guards over nested
   `if`/`else`. **Never** nest ternary expressions.
3. **Explain the "why" at reactive boundaries.** Put a short plain-English comment
   above non-obvious mechanics, e.g. why `try/finally` wraps the tracking stack, or
   how a Proxy trap delegates to `PodNode`.
4. **Thin Proxy traps.** State-tree logic lives in the monomorphic `PodNode` class
   (`src/node.ts`). Proxy wiring (`src/proxy.ts`) only translates property access
   into `PodNode` calls. No business logic inside `get`/`set` traps.
5. **Readable types.** Avoid deep conditional-type gymnastics unless the recursive
   `Pod<T>` paths need it. Name intermediate helper types (`WritablePodMethods`,
   `PodChildren`).
6. **Small files with one job.** Keep each file to roughly 150 lines with a single
   responsibility.
7. **Tests are living specs.** Use `describe` / `it` blocks that read as
   plain-English behavioural guarantees, one behaviour per `it()`, and no shared
   mutable state between tests (reset with `restorePods()` in `afterEach`).

## Performance Rules

What keeps the engine fast:

1. **Fixed object shapes.** Initialise **every** field of `PodNode` and
   `SatelliteInstance` in the constructor, always in the same order. Never attach
   ad-hoc properties after construction (it deoptimises V8/Hermes hidden classes).
2. **Cache child proxies.** Store child nodes and their Proxy wrappers on the parent node
   (`namedChildren` for names, `itemNodes` for the positions of a list). `state$.a.b === state$.a.b`
   must be `true`, with zero allocations on repeat reads.
3. **Fast-path notification.** In `notify()`, return early when there are no
   subscribers and handle a single subscriber without allocating an array.
4. **Bidirectional dependency cleanup.** Every satellite tracks its dependency
   nodes and removes itself from each node's subscribers before re-running and on
   `disconnectSubscriber()`, so conditional reads never leave stale subscriptions.
5. **No `structuredClone` on hot paths.** Clone only when `.snapshot()` is called
   explicitly, never during `.get()` or `.set()`.
6. **A guard that nearly always fails is asked before the call, not inside it**
   (`registerAndReportRoot`, `forgetCopies`; since 2026-11-29 also `wakeIfChanged` from
   `watchRow`, the row's version against the one it rendered, and whether a row's output is a
   list of children, written inside `SatelliteRow`: three calls fewer for every new row), and
   a trap has no wrapper function. Keep
   it to that: taking a third of the library's calls out of a partial update (5,953 to
   4,044 per click; about a hundred of them came back the same day, when the list's shape
   check per write turned out to be needed, see `RowList`) took an eighth off the library's own time (162 to 141 µs of a click
   of about a millisecond, 2026-11-25) and nothing measurable off any other row, so a
   call is worth about 10 ns there, and not worth a line that is harder to read.
   `node benchmarks/krausest/profile.mjs --app rocket-keyed --benchmark 03 --calls`
   prints how often every function is called by one click.
7. **A function created at load is heap, whether or not it ever runs** (2026-11-29). A
   function declared at the top of a module, or a method of a top-level class, costs about 180
   bytes of ready memory (its closure, its SharedFunctionInfo, its feedback cell, its slot in
   the module's scope); one declared inside a function that has not run costs about 15; one
   that runs at load costs 150 to 700 more, for its bytecode. Count them before adding a
   top-level helper to a module every app loads, and make a part most apps never use by a
   factory at its first use (`createListCopies`, `createComputedPodMethods`, the record's methods
   inside `startStateRecord`; the look at the rows told in a task is a closure made where the
   first of them is told: ready memory 1,410,856 with one-pass rows against 1,410,608 before, +248
   bytes, measured in the real tree on 2026-11-30). A part an app reaches only through an import of its own needs no
   factory where a bundler leaves it out: `persist.ts` went back to module functions on 2026-11-30,
   and pays for them only where nothing shakes (Metro by default, Node, a dev server).
8. **A hot function stays under V8's inlining budget** (2026-11-29). V8 inlines a callee into
   its caller only within a budget of bytecode (not measured here; its flag is
   `--max-inlined-bytecode-size`), and a function that carries a rare branch in line can use it
   up, so that what it calls is no longer inlined either. Five rounds of fixes had taken
   `recompute` from 120 to 236 bytes of bytecode, a satellite's `run` from 89 to 203 and the
   flush from 338 to 430; with the budget raised and nothing else changed, the diamond
   benchmark was back where it had been. Move the rare branch
   out of line and ask its guard before the call (`hasRunTooOften` for the loop guard's counts,
   the record's notes as its own methods).

## Hard Rules

- Wrap every change to the tracking stack or the batch depth in `try/finally`, so an
  exception can never leave the reactive graph in a corrupted state.
- No `@ts-ignore`, no `@ts-expect-error`, and no `any` in public types.
- No access to `window`, `document`, or `localStorage` at module evaluation time.
  Touch browser globals lazily inside functions so imports stay SSR- and
  React Native-safe.
- Do not change the public contracts in `src/types.ts` without a maintainer's decision.

## Verification Commands

Run these before you hand work back. All of them must pass:

| Command | What it checks |
| :--- | :--- |
| `pnpm typecheck` | `tsc --noEmit` under `"strict": true`, zero errors |
| `pnpm test` | Full Vitest suite (`tests/**/*.test.ts` in node, `tests/**/*.test.tsx` in jsdom) |
| `pnpm test:coverage` | Coverage thresholds: **>98%** statements, branches, functions and lines |
| `pnpm build` | tsup ESM + CJS + `.d.ts` output for every entry |
| `pnpm size` | size-limit budgets; core must stay **< 6.35 kB gzipped**, and **< 4.95 kB** without `persist` |
| `pnpm test:dist` | The types of every entry resolve with `bundler`, `node16` (from an ES module and from CommonJS) and `node10`, options take `undefined` under `exactOptionalPropertyTypes`, `package.json` is exported, no entry imports a chunk for nothing, one built file of each format imports React (the adapters of Recoil and of React's hooks aside), and its list of the eighteen entries is the `exports` map's and `typesVersions`' (`tests/dist/packaging.mjs`); no shortened internal name is also public or external; the built ESM and CJS `async` and `react` entries share one request tracker; the built `rocket-state mcp` command speaks MCP over stdio and shows what the built library reports to it; a pinned short name (`persistRoot` is `$P`) is the one in both formats and on no built-in prototype; a production bundle that enables DevTools behind `process.env.NODE_ENV` carries none of the bridge, also one that calls `broadcast()` everywhere, bundled with esbuild, Rollup and Rolldown (`tests/dist/broadcastStripped.mjs`); an app that never imports `persist` carries none of persistence, one that does loads and writes, and the built ESM and CJS files refuse each other's `persist()` values (`tests/dist/persistStripped.mjs`); an app that never imports `refPod` or `useRefPod` carries none of `src/refPod.ts`, and a built ref pod has no `get()` and wakes nobody (`tests/dist/refPodStripped.mjs`); `rocket-state` does not export `enableMapsAndSets`, an app that imports only `rocket-state` and `rocket-state/react` carries none of `src/collections/` (the rows of `<Satellite.Each>` over a `Map` or a `Set` included), the built switch of `rocket-state/collections` and of `rocket-state/collections/react` writes and wakes, in ESM and in CJS, and the built `rocket-state/collections/react` renders a `Map`'s and a `Set`'s rows in jsdom, bundled from ESM and required as CJS (`tests/dist/collectionsStripped.mjs`); an app that makes ref pods, computed pods and persisted pods and enables DevTools, without the switch, carries none of `src/collections/`, and with it those pods work from the built ESM and CJS files (`tests/dist/collectionsReach.mjs`); an app of the switch and one adapter carries the sender and none of the engine or the bridge, no adapter reaches the engine, a production build of an app of each adapter, written as its pages show it with the session and the report behind `process.env.NODE_ENV`, carries nothing of the package (React's hooks, which are called in production too, keep their own code and no sender), the built bridge and the built adapters report to one session in ESM, in CJS and in Node, and a Node app that imports Valtio, and one that requires it, has its proxy reported (`tests/dist/adaptersStripped.mjs`); the switch of either entry reaches the pods of the built core in ESM, in CJS, and in one Node program that `import`s one entry and `require`s the other (`tests/dist/crossEntry.*`); every built file, in every entry folder, reads no internal property by its long name (`tests/dist/shortNames.mjs`); the built `rocket-state skills` command installs both skills into an empty project |
| `pnpm recipes:check` | Every recipe in `recipes/` type-checks against the library's source (the Next.js and React Native apps against the packages the two test apps install) and the patterns' tests pass |
| `pnpm test:shortnames` | The whole suite with the internal property names shortened as in the published build |
| `pnpm test:freeze` | The whole suite with every value the engine hands out, and every value a pod is given, frozen, so that a write that changed one in place throws (a `Map` or a `Set`, which `Object.freeze` does not stop, has `set`, `add`, `delete` and `clear` shadowed on the value by functions that throw: `lockCollection` in `tests/helpers/freezeCheck.ts`); writing into the shared empty dependency map throws too (`vitest.freeze.config.mjs`, which adds the calls to `src/` as it loads it) |
| `pnpm gates` | Every row of this table except the benchmarks, side by side where that is safe (about 20 s); `-- --matrix` adds React 16.8.0, 17.0.2, 18.3.1 and 19.0.0, then each adapter's library at its pinned versions, one after another |
| `pnpm test:compiler` | The React tests with the React Compiler on: once with the test components compiled, once with `src/react` compiled too |
| `pnpm test:next` | Builds `tests/next-app` (Next.js App Router) against the packed library, with and without the React Compiler, and checks it in Chrome |
| `pnpm test:native` | Installs the packed library into `tests/native-app` (React Native, Expo), runs that app's engine checks in Node, bundles it with Metro for iOS and Android and compiles both with Hermes; `-- --device` also runs the app in the iOS Simulator and reads back its results |
| `pnpm bench:report` | Benchmarks against `@legendapp/state`, regenerates `BENCHMARKS.md` |
| `pnpm bench:table` / `pnpm bench:compare` | Prints the WIN / tie / LOSS table against every library from the stored results / after measuring again (`KRAUSEST_CPU_RUNS=40 pnpm bench:compare` for more than the official 15 runs per row) |
| `pnpm docs:build` | VitePress site builds with no broken links or warnings |

Tooling notes:

- Vitest 5 runs two projects defined in `vitest.config.ts`: `core` (node) for
  `*.test.ts` / `*.bench.ts` and `react` (jsdom) for `*.test.tsx` / `*.bench.tsx`.
- `vitest.compiler.config.mjs` is a separate config: a small Vite plugin runs
  `babel-plugin-react-compiler` over `tests/**/*.tsx` (and `src/react` with `--mode library`)
  before Vite's own transform. It keeps its own cache folder and turns `fsModuleCache` off, so
  the normal suite is never served a compiled file. It prints how many components were compiled;
  `tests/react.compiler.test.tsx` fails that run if its components were not.
- `tests/next-app/` is a standalone Next.js app with its own `package.json` (not part of the
  root install, excluded from the root `tsconfig.json`). `tests/next-app/check.mjs` installs the
  packed tarball into it. Its `.next`, lockfile and tarball are git-ignored.
- `tests/native-app/` is a standalone React Native app (Expo, plain JavaScript) set up the same
  way. `engineChecks.js` uses nothing but the library, so the same checks run in Node and on
  Hermes; `App.js` adds the checks that need React Native's renderer and the device's
  `AsyncStorage`, shows the results and posts them to `EXPO_PUBLIC_REPORT_URL`. Without
  `--device` nothing is executed on Hermes: the gate proves that Metro resolves every entry
  point through `exports` and that Hermes compiles the bundle. The versions in its
  `package.json` are the ones the Expo release pins (`node_modules/expo/bundledNativeModules.json`);
  change them together.
- The Krausest harness (`benchmarks/krausest/`) follows the official runner, and its numbers
  are only worth publishing from an idle machine on AC power, with Chrome in a visible,
  uncovered window on the main screen: `benchmarks/krausest/README.md` has the conditions, and
  `ARCHITECTURE.md`, "The benchmark harness", why each exists.
  `node benchmarks/krausest/profile.mjs --app A --benchmark NN [--library <dist folder>]` shows
  where the JavaScript time of one row goes; it is a tool, never a source of published numbers.
- `pnpm.overrides` in `package.json` gives VitePress its own Vite 6 (`vitepress>vite`). VitePress 1
  asks for Vite 5, which no longer receives security fixes, and builds and serves the site on
  Vite 6 as well; the tests and the recipes keep the Vite the root installs. Remove the override
  when the site moves to a VitePress that asks for a maintained Vite itself.
- Vitest 5 benchmarks use the `bench` test-context fixture, not a `bench` export:
  `test('reads', async ({ bench }) => { await bench.compare(bench('a', runA), bench('b', runB)); })`.

## Commit Conventions

Every commit must follow [Conventional Commits](https://www.conventionalcommits.org/).
`commitlint` enforces this through the husky `commit-msg` hook, and
`semantic-release` uses the commit types to pick the next version.
Never choose a version by hand: the one version a person writes down is the first of a
release series (below).

**Only a maintainer merges into `main`, and only what the project owner has approved; only the
release owner releases.** A pull request needs the approval of the one account `.github/CODEOWNERS`
names before it can be merged. No workflow pushes a commit to `main` and no pull request is
merged automatically. Pull requests are squash-merged,
so the pull request's title is the commit that decides the release. A release is started by
hand (`release.yml`, `workflow_dispatch`: a run started by anyone but the account that job
names is skipped) and approved by that account in the `npm` environment; it pushes a
tag and a GitHub Release, never a commit, so there is no `CHANGELOG.md` and `version` in the
repository's `package.json` stays the first version of the series. Do not add a workflow that
pushes to `main`, merges a pull request, or runs with a secret on `pull_request`.

**The two compatibility watchdogs open pull requests of their own.** `react-compatibility.yml` and
`adapter-compatibility.yml` test each new release of React and of every adapter's library daily;
what passes is proposed in a pull request titled `docs: verify compatibility with ...` from
`automation/react-compatibility` or `automation/adapter-compatibility` (which releases nothing),
and a failure opens an issue. A maintainer merges those pull requests like any other. The code of
a release runs only in a Docker container, with no network while its tests run, in a job whose
token can only read; the job that holds a token that writes installs and runs nothing, and no job
that holds a secret or an identity token restores an Actions cache: `ARCHITECTURE.md`, "Release
compatibility checks".

The package is released in series: it launches as `0.1.0-alpha.0`, works its way up through
alpha, moves to beta, and then to the real release. `releaseSeries` in `release.config.js` says which series
a release of `main` belongs to; today it is alpha.

| Commit | During alpha and beta | After the real release |
| :--- | :--- | :--- |
| `fix: ...` | **next prerelease** (`0.1.0-alpha.3` -> `0.1.0-alpha.4`) | **patch** (`0.1.0` -> `0.1.1`) |
| `perf: ...` | **next prerelease** | **patch** |
| `feat: ...` | **next prerelease** | **minor** (`0.1.0` -> `0.2.0`) |
| `feat!: ...`, or `BREAKING CHANGE:` in the body | **next prerelease** | **minor** below 1.0.0 (`0.2.0` -> `0.3.0`), **major** from 1.0.0 (`1.0.0` -> `2.0.0`) |
| `docs:`, `chore:`, `test:`, `refactor:`, `ci:`, `build:`, `style:` | no release | no release |

Use a scope when it helps (`feat(react): ...`, `fix(async): ...`). Dependency
updates use `chore(deps): ...`.

How the series work (proven in a scratch repository with the real semantic-release):

- **semantic-release cannot give a series its first number.** It starts a prerelease series
  at `.1` (`1.0.0-alpha.1`, never `-alpha.0`) and real releases at `1.0.0`, and hands plugins
  a copy of the version, so no plugin can change it. So `.github/scripts/start-release-series.mjs`,
  which `release.yml` runs right before semantic-release, publishes
  `releaseSeries.firstVersion` (`0.1.0-alpha.0`) the first time a series is released, and tags it
  the way semantic-release does: the tag `v0.1.0-alpha.0` and a git note
  (`refs/notes/semantic-release-v0.1.0-alpha.0`, `{"channels":[...]}`) that names its npm
  channel. semantic-release counts on from that tag. Never delete a release tag or its note:
  without the note, a series published under its own dist-tag loses track of its last
  release and numbers the next one again. The script does nothing once the tag exists.
- **Inside a prerelease series every release adds one to the last number**, whatever the
  commits are: semantic-release takes the higher of "the last prerelease plus one" and "the
  release type applied to the last version, then `-alpha.1`", and a patch or a minor applied
  to `0.1.0-alpha.3` is `0.1.0`, so the first wins. A major would be `1.0.0-alpha.1`, which is
  why `release.config.js` makes a breaking change a minor while `firstVersion` is below 1.0.0
  (`releaseRules`). From `firstVersion: '1.0.0'` on, a breaking change is a major again.
- **While `main` publishes prereleases, semantic-release needs a branch it could publish real
  releases from**, or it refuses to run (`ERELEASEBRANCHES`). That branch is `stable` on GitHub
  (`SETUP_CHECKLIST.md`): nothing is pushed to it and no workflow releases from it.
- **Moving to the next series** (beta, then the real release, `0.1.0` or `1.0.0`) is a change of
  `releaseSeries` and of `version` in `package.json`, in one commit of their own:
  `CONTRIBUTING.md`, "Moving from alpha to beta, and to the real release".


## Where Things Live

- `ARCHITECTURE.md` is how the engine works and why (see "Architecture" above).
- `CONTRIBUTING.md` is the short guide for a first contribution: setup, the checks, the style,
  how releases and the versions of the docs work, and how to write a docs page.
- `recipes/` is working code to copy from, for GitHub only: five apps (`apps/`) and twenty
  patterns (`patterns/`, one file and one test each) that fill the places where another library
  has something built in. It is **never shipped** (`files` in `package.json` does not list it)
  and must not be imported by `src/`. A recipe uses the public API only; a pattern that needs
  more is reported, not given an API. The part of each recipe shown on the site is between
  `// #region snippet` and `// #endregion snippet`, which `docs/recipes/*.md` import with
  `<<< @/../recipes/...#snippet`, so the site cannot show code the file does not have.
  `<RecipeSource path="..." />` is the link to the file on GitHub.
- `docs/` is the website (VitePress), published at rocket-state.com, in five arms
  (`docs/.vitepress/sidebar.ts`): Why, Agent (`/agent/`, the MCP server for any state library),
  Libraries (`/libraries/`, a page per library), Engine (Rocket State's own state: `/learn/`,
  `/from/` and `/recipes/`, one sidebar) and Reference; and the blog (`docs/blog/`, its parts in
  `docs/.vitepress/theme/blog/`), which is not versioned and whose articles keep the contract in
  `CONTRIBUTING.md`, "Writing a blog article". A moved page gets a line in
  `docs/public/_redirects`. A page's heading ids are linked from the
  sidebar, so keep them when you edit a heading. `pnpm docs:check` verifies every sample,
  import, link and anchor, and runs before every docs build. The home page
  (`docs/.vitepress/theme/landing/`) sets the standard every visual on the site must meet.
  How the site is built (step drawings, live demos, race tables, versions) is in
  `ARCHITECTURE.md`, "The docs site".
- Numbers on the site and in the README are never typed by hand. `pnpm bench:report` writes
  `BENCHMARKS.md`, `benchmarks/comparison.json` (read by the charts), two marked blocks in
  `README.md`, and the README's images in `docs/public/readme/`.
- `skills/` holds the two skills `npx rocket-state skills` installs for coding agents. They
  ship with the package, and `tests/skills.test.ts` type-checks every sample in them.
- `compatibility/verified.json` is every release of React and of the adapters' libraries that
  passed its tests, with the day; the README's two compatibility tables are generated from it,
  and only the watchdogs or `.github/scripts/compatibility/record-results.ts` write it. Which
  versions each library supports (`minimum`, `excluded`, `pinned`) is
  `.github/scripts/compatibility/supported-versions.ts`; `pinned` is also the `react` and
  `adapters` matrices of `ci.yml` (a test keeps them equal). `CONTRIBUTING.md` has the commands
  that test and record releases from a local machine.
- `SETUP_CHECKLIST.md` lists the one-time manual GitHub, Cloudflare and npm steps that the
  automation depends on, and the rules it serves (only a maintainer merges, and only what the
  project owner has approved; only the release owner releases).
