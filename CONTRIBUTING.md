# Contributing to Rocket State

Thank you for helping. Everyone taking part is expected to follow the
[Code of Conduct](./CODE_OF_CONDUCT.md). This guide covers setup, the checks every change must pass, the code style,
and the commit conventions that drive releases. `AGENTS.md` holds the same rules in more detail,
and `ARCHITECTURE.md` the invariants the engine relies on; read both before changing `src/`.

## Setup

Requirements: Node.js 18 or later and pnpm (the version is pinned in `package.json` under
`packageManager`; `corepack enable` picks it up).

```sh
pnpm install
```

`pnpm install` also installs the husky Git hooks, including the `commit-msg` hook that checks commit
messages.

## Verification gates

Run these before opening a pull request. CI runs the same gates.

| Command | What it enforces |
| :--- | :--- |
| `pnpm typecheck` | `tsc --noEmit` under `"strict": true` with zero errors. This also compiles `tests/example-use.typecheck.tsx`, the type-checked tour of the public API, so a change that breaks documented usage fails here. |
| `pnpm test` | The full Vitest suite: `tests/**/*.test.ts` in Node (`core` project) and `tests/**/*.test.tsx` in jsdom (`react` project). |
| `pnpm test:coverage` | The suite with V8 coverage. Thresholds: **more than 98%** of statements, branches, functions, and lines across `src/`. |
| `pnpm build` | tsup builds ESM, CommonJS, and `.d.ts` output for all eighteen entry points into `dist/`. |
| `pnpm size` | `size-limit` budgets for every entry point (run `pnpm build` first). The core must stay under 6.35 kB gzipped (4.95 kB for what an app that does not import `persist` ships), the React entry under 11.9 kB. |
| `pnpm test:dist` | Checks that no internal property name shortened by the build is also public or external, then loads the built ESM and CommonJS files and checks that `rocket-state/async` and `rocket-state/react` share one request tracker (run `pnpm build` first). |
| `pnpm test:shortnames` | The whole suite again with the engine's internal property names shortened exactly as the published build shortens them (`INTERNAL_PROPERTY_NAMES` in `tsup.config.ts`). |
| `pnpm gates` | Every check in this table except the benchmarks, side by side where that cannot change a result (about 20 seconds). `pnpm gates -- --matrix` also runs the suite on React 16.8.0, 17.0.2, 18.3.1 and 19.0.0, then each adapter's tests on its library's pinned versions. |
| `pnpm test:compiler` | The React tests again with the React Compiler switched on: once with the test components compiled, once with `src/react` compiled as well. Prints how many components were really compiled. |
| `pnpm test:next` | Builds the Next.js App Router app in `tests/next-app` against the packed library, with and without the React Compiler, and checks server HTML, hydration and interaction in Chrome (needs a local Chrome and network access for the first install). |
| `pnpm test:native` | Installs the packed library into the React Native app in `tests/native-app` (Expo), runs its engine checks in Node, bundles it with Metro for iOS and Android and compiles both bundles with Hermes (needs network access for the first install). `pnpm test:native -- --device` also runs the app in the iOS Simulator and reads back its results (needs a Mac with Xcode). |
| `pnpm format` / `pnpm format:check` | Prettier: rewrites files in the project style / fails if any file is not formatted (CI runs the check). |
| `pnpm bench` | Builds the library, then runs the Vitest micro-benchmarks in `benchmarks/` against `@legendapp/state` and writes `benchmarks/results.json`. |
| `pnpm bench:size` | Bundle and package size comparison with Legend-State, one esbuild method for every library (needs `pnpm build`); writes `benchmarks/size-comparison.json`. |
| `pnpm bench:krausest` | Builds the library and the js-framework-benchmark apps, then measures them in real Chrome (needs a local Chrome). |
| `pnpm bench:report` | Runs all three of the above and regenerates `BENCHMARKS.md` from their results. Do not edit `BENCHMARKS.md` by hand. |
| `pnpm bench:table` | Prints one table from the stored results: Rocket State against every library, category by category, as WIN / tie / LOSS. Losses are printed as losses. `--strict` (after `--`) exits with code 1 if any is a clear loss to a state library. |
| `pnpm bench:compare` | `pnpm bench:report`, then `pnpm bench:table`: measure everything again (about half an hour, needs a local Chrome) and print the table. |
| `pnpm docs:dev` / `pnpm docs:build` | Serves / builds the VitePress site in `docs/`. The build fails on dead links. |

Benchmarks are timing-sensitive: run them on an otherwise idle machine, and do not compare numbers
from different machines.

## Readability rules

Optimise for a reader who opens a file for the first time. They should understand how the reactive
graph works in under two minutes.

1. **Descriptive names only.** No single-letter or abbreviated variables (`n`, `t`, `fn`, `cb`, `v`)
   outside tiny array callbacks. Use domain nouns: `podNode`, `subscriber`, `previousValue`,
   `pendingSubscribers`.
2. **Flat, linear control flow.** Prefer early `return` guards over nested `if` / `else`. Never nest
   ternary expressions.
3. **Explain the "why" at reactive boundaries.** A short comment above non-obvious mechanics, such as
   why a `try` / `finally` wraps the tracking stack.
4. **Thin Proxy traps.** State-tree logic lives in `PodNode` (`src/node.ts`). `src/proxy.ts` only
   translates property access into `PodNode` calls.
5. **Readable types.** Avoid deep conditional-type tricks beyond what the recursive `Pod<T>` paths
   need, and name intermediate helper types.
6. **Small files with one job.** Roughly 150 lines per file, one responsibility each.
7. **Tests are living specs.** `describe` / `it` blocks that read as plain-English guarantees, one
   behaviour per `it()`, no shared mutable state between tests (reset with `restorePods()` in
   `afterEach`).

Hard rules: wrap every change to the tracking stack or batch depth in `try` / `finally`; no
`@ts-ignore`, `@ts-expect-error`, or `any` in public types; no access to `window`, `document`, or
`localStorage` at module evaluation time; the core never imports `react` or `react-dom`, and the
package has no runtime dependency (do not add one). The contracts in `src/types.ts` are locked:
discuss changes to them in an issue first.

## Commit conventions and releases

Every commit must follow [Conventional Commits](https://www.conventionalcommits.org/). commitlint
checks this in the `commit-msg` hook and in CI. A release is cut by the release owner, who starts the
`Release & npm Publish` workflow by hand and approves it (a run anyone else starts is skipped): semantic-release then reads the commit
types since the last release, picks the next version, publishes to npm, and creates a tag and a
GitHub release with the notes. Nothing is released by a push, and a release pushes no commit to
`main`. Nobody chooses a version by hand, except the first version of a release series (see the next
section).

Pull requests are squash-merged, so a pull request's **title** is the commit that counts: write it as
a Conventional Commit. Only a maintainer merges, once the project owner has approved the pull request
(`.github/CODEOWNERS`); no pull request is merged automatically, Dependabot's
included, nor those of the two compatibility watchdogs: when new React releases, or new releases
of an adapter's library, pass their tests, a workflow opens a pull request titled
`docs: verify compatibility with ...` from its own branch (`automation/react-compatibility`,
`automation/adapter-compatibility`), which a maintainer reviews and merges like any other.

The package is in its alpha series: the first release is `0.1.0-alpha.0`, and every release after it
adds one to the last number until the package moves to beta, and then to the real release.

| Commit | During alpha and beta | After the real release |
| :--- | :--- | :--- |
| `fix: ...` | next prerelease (`0.1.0-alpha.3` -> `0.1.0-alpha.4`) | patch (`0.1.0` -> `0.1.1`) |
| `perf: ...` | next prerelease | patch |
| `feat: ...` | next prerelease | minor (`0.1.0` -> `0.2.0`) |
| `feat!: ...`, or `BREAKING CHANGE:` in the body | next prerelease | minor below 1.0.0 (`0.2.0` -> `0.3.0`), major from 1.0.0 (`1.0.0` -> `2.0.0`) |
| `docs:`, `chore:`, `test:`, `refactor:`, `ci:`, `build:`, `style:` | no release | no release |

Use a scope when it helps: `feat(react): ...`, `fix(async): ...`. Dependency updates use
`chore(deps): ...`.

### Moving from alpha to beta, and to the real release

This is for maintainers. `releaseSeries` in `release.config.js` says which series a release of `main`
belongs to. semantic-release cannot number the first version of a series, so that one is written down:
`releaseSeries.firstVersion`. In the next release run, `.github/scripts/start-release-series.mjs`
publishes that version and tags it, and semantic-release numbers every release after it.

**To move to beta:**

1. In `release.config.js`, set
   `releaseSeries = { prerelease: 'beta', firstVersion: '0.1.0-beta.0', distTag: 'latest' }`.
2. In `package.json`, set `"version"` to `"0.1.0-beta.0"`. The script refuses to publish when the two
   differ. `README.md` and `docs/learn/install.md` each have one sentence that says "alpha": change it
   in the same commit (and take it out for the real release).
3. Commit the two files, and nothing else, as `chore(release): move to beta`, merge it to `main`, and
   run the release workflow right away. Anything else merged before that run would be published in
   `0.1.0-beta.0` with no line in its notes.
4. The release job publishes `0.1.0-beta.0`. The next release after a `fix:`, `feat:` or breaking
   change is `0.1.0-beta.1`, then `0.1.0-beta.2`, and so on.

**To make the real release**, the same four steps with these values:

- as `0.1.0`: `releaseSeries = { prerelease: false, firstVersion: '0.1.0', distTag: 'latest' }` and
  `"version": "0.1.0"`. After it, a `fix:` is `0.1.1`, a `feat:` `0.2.0`, and a breaking change also
  `0.2.0` (a minor, as is usual below 1.0.0). Moving to `1.0.0` later is the same change once more,
  with `firstVersion: '1.0.0'`.
- as `1.0.0`: `releaseSeries = { prerelease: false, firstVersion: '1.0.0', distTag: 'latest' }` and
  `"version": "1.0.0"`. After it, a breaking change is `2.0.0`.

A real release is always published under npm's `latest` tag. Once it is out, the `stable` branch on
GitHub (`SETUP_CHECKLIST.md`) is no longer read and may be deleted.

`version` in the repository's `package.json` is the first version of the series, not the latest
release: a release pushes no commit, and the package npm gets carries the released version. The docs
site shows the version from that field (`0.1 alpha`), which is right for a whole prerelease series.
Before the first real release is followed by a second one, the docs must read the version from the
newest release tag instead (`docs/.vitepress/docsVersion.ts`), or they would keep showing the first.

To check a step: `git ls-remote --tags origin 'v0.1.0-beta.*'` lists the tags, and
`npm view rocket-state dist-tags` shows what `npm install rocket-state` installs. If the job failed after
the script published but before it tagged, run the job again: the script sees that npm has the
version and only tags it.

## Adding a subpath module

A new entry point such as `rocket-state/example` needs all of the following in the same pull request:

1. **Source:** `src/example/index.ts` exporting the public API. Import internal core files directly
   (`../pod`, `../tracking`); the core must never import the new module.
2. **Build:** an entry in `tsup.config.ts`, for example `'example/index': 'src/example/index.ts'`.
   React-dependent modules keep `react` and `react-dom` external.
3. **Exports map:** a `"./example"` entry in `package.json` with `types`, `import`, and `require`
   paths pointing at `dist/example/index.d.ts`, `.js`, and `.cjs`.
4. **Size budget:** an entry in `.size-limit.json` for `dist/example/index.js`.
5. **Types:** public types in `src/types.ts`, re-exported from both `src/index.ts` and the new entry.
6. **Tests:** a `tests/example.test.ts` (or `.test.tsx` for React code) that keeps coverage above 98%,
   and usage added to `tests/example-use.typecheck.tsx`.
7. **Docs:** a page under `docs/learn/`, an entry in `docs/.vitepress/sidebar.ts`, a page under
   `docs/reference/`, the cheat sheet, and the entry-point tables in `README.md` and
   `docs/learn/install.md`.

## Testing against another React version

CI runs the test suite against React 16.8.0, 17.0.2, 18.3.1, and 19.0.0. To reproduce one locally:

```sh
pnpm add -D react@17.0.2 react-dom@17.0.2 && pnpm test
```

Then restore the default versions, and do not commit the changed `package.json` or lockfile:

```sh
git checkout -- package.json pnpm-lock.yaml && pnpm install
```

The adapters' libraries have pinned versions of their own, which CI runs as `adapters (<line>
<version>)`. One of them, with `package.json`, the lockfile and `node_modules` put back afterwards:

```sh
node .github/scripts/compatibility/run-pinned.ts --line jotai --version 3.0.2
```

The lines, and the versions each supports (`minimum`, `excluded`, `pinned`), are in
`.github/scripts/compatibility/supported-versions.ts`. A change to `pinned` is a change to the
matrices in `ci.yml` as well; `tests/compatibility.workflows.test.ts` fails until both agree.

### Recording releases from your own machine

The daily watchdogs test a few releases of each line per run. To test many at once (every release
of a library, for instance) and record them, run the same two steps locally. Both work from the
repository's root, on Node 24.2 or later (the scripts are TypeScript that Node runs as it is), and
the first needs Docker running:

```sh
# Tests every release of jotai and recoil not recorded yet, newest first, each in Docker
# containers of its own, and appends each result to compatibility-results.jsonl. Stop it with
# Ctrl-C and run it again to resume.
node .github/scripts/compatibility/test-releases.ts --line jotai,recoil --cap 1000

# Records the passes in compatibility/verified.json and regenerates the README's tables.
# No git, no GitHub: review the two files and commit them.
node .github/scripts/compatibility/record-results.ts
```

**This runs code nobody has reviewed: every new release of a library, the day it is published.**
In the containers it has no network, and sees neither your files nor your credentials: only a copy
of the repository at `HEAD` (commit what you want tested; uncommitted changes are not). With
`--no-container` each release is installed into your working tree instead and its tests run on your
machine as you, with your SSH keys, tokens and browser sessions within reach: use it only for a
release you trust. It refuses to start while `package.json` or `pnpm-lock.yaml` differ from `HEAD`
(a run that was killed leaves a release in them); `git checkout HEAD -- package.json
pnpm-lock.yaml && pnpm install --frozen-lockfile` puts them back.

`--watchdog adapters` (or `react`) takes every line of one watchdog; `--date YYYY-MM-DD` records the
day the releases were tested when that was not today.

## Documentation

The docs are a VitePress site in `docs/`, published at rocket-state.com.

- **Structure.** Five arms in the header, each with its sidebar in `docs/.vitepress/sidebar.ts`:
  Why (`why/`), Agent (`agent/`: the MCP server, for whatever library holds the state), Libraries
  (`libraries/`: a page that lists them all, and each library's own pages), Engine (Rocket State's
  own state: `learn/`, `from/` and `recipes/`, which share one sidebar) and Reference
  (`reference/`). The blog (`blog/`) comes after them, and is written as "Writing a blog article"
  below says. A page you move keeps its old address: add a line to `docs/public/_redirects`.
  A page title names the problem it solves. The chips under it
  in the sidebar are the things a developer types, and each links to a heading id on the page
  (`` ## `pod()` {#pod} ``). If you rename a heading, keep its id.
- **Every sample must be real.** `pnpm docs:check` parses every TypeScript sample, checks that every
  name imported from `rocket-state` is really exported, rejects API names that no longer exist, and
  follows every internal link and sidebar chip to a page and a heading. It runs before
  `pnpm docs:build`.
- **No hand-written numbers.** Speed and size figures come from `pnpm bench:report`, which writes
  `BENCHMARKS.md`, `benchmarks/comparison.json` (what the charts read), the two generated blocks in
  `README.md` and the README's images. Prose links to the measurements instead of quoting them.
- **Visuals explain, they do not decorate.** The step-by-step diagrams use
  `docs/.vitepress/theme/components/StepFrame.vue`: a caption per step, movement only while on
  screen, a pause button, and no automatic movement for readers who asked for reduced motion.
- **Voice.** Plain, confident, concrete. Say what something does before naming it, and be honest
  about limits. The rules are under "Writing a docs page" below.
- The two compatibility tables in `README.md` (React's and the adapters') are generated from
  `compatibility/verified.json`; never edit them by hand, and keep their markers.

### Writing a docs page

- You are explaining to a capable React developer who has never seen this library and is deciding
  whether to adopt it. They are busy. Earn each paragraph.
- Short sentences. No hype words ("blazing", "powerful", "seamless", "simply", "just",
  "effortless") and no exclamation marks. American spelling.
- Never claim "better", "faster" or "smaller" in prose without a number, a code comparison or a
  demo on the same page, and never type a benchmark number: a component reads it from the report.
- Say what something does before naming it: "run code when state changes" comes before the word
  "satellite". Define each of the four project words the first time a page uses it: **pod** (a
  reactive value), **satellite** (a function that re-runs when the pods it read change),
  **liftoff** (wait until something is true, then run once), **launch** (a batch: many updates,
  one reaction).
- A page title names the problem in plain words. A guide of the Agent or the Engine opens with
  `<p class="lede">` (what the reader will be able to do), shows a complete, runnable sample
  within the first screen, and ends with one `<p class="next">` link.
- Code first, then explanation. Every sample is real: correct imports, correct API, would
  compile. Pod variables end in `$` (`cart$`, `user$`). React samples `import React from 'react'`.
- Tables for anything with two or more dimensions, lists for parallel points, and no bullets
  nested deeper than one level.
- Links are absolute site paths without `.md` (`/learn/state/lists#push`).
- A page that sells carries no list of shortcomings: each trade-off lives on `/why/trade-offs`
  with its reason, and other pages link there.

### Writing a blog article

The blog is at `/blog/`, one page per article (`docs/blog/<slug>.md`, served at `/blog/<slug>`) and
one per topic (`/blog/topics/<topic>`). It is not versioned: only the newest build of the site has it.
Write an article as you write a docs page (the voice, the samples, the links and the figures follow
"Writing a docs page" above), against the contract below, which `pnpm docs:check` holds every article
to, with a sentence for each breach. `docs/blog/the-sample-article.md` uses every part an article may
use; start from a copy of it.

**The file.** Its name is the slug: lowercase words and hyphens (`why-agents-read-state.md`). The
slug is the address, and the address never changes once published (a moved article gets a line in
`docs/public/_redirects`).

**The frontmatter.** Exactly these fields, and no others:

| Field | Required | What it is |
| :-- | :-- | :-- |
| `title` | yes | The heading and the `<title>`. 60 characters at most. |
| `description` | yes | The lede under the title and the meta description: 110 to 160 characters, one or two sentences that answer the title. |
| `date` | yes | The real day of publication, `YYYY-MM-DD`. For the machines only: it is the structured data's `datePublished`, the feeds' item dates, the sitemap's `lastmod` and `article:published_time`. No page shows a date (`pnpm docs:build` fails on a blog page that shows one). |
| `updated` | no | The day it last changed in substance, `YYYY-MM-DD`, not before `date`. For the machines only, as `date`: `dateModified` and the sitemap's `lastmod`. |
| `author` | yes | An id from `docs/.vitepress/theme/blog/authors.ts`. |
| `topic` | yes | An id from `docs/.vitepress/theme/blog/topics.ts`, written on one line (`topic: ai-coding`). |
| `keywords` | no | A list of at most 8 words or short phrases. |
| `takeaways` | yes | 3 to 5 sentences, each 40 to 240 characters and ending with a full stop, each a complete claim that stands alone when quoted. Drawn as "Key takeaways" before the first paragraph. |
| `faq` | no | 1 to 8 entries of `question` (ending with `?`) and `answer` (plain text: no Markdown, no HTML). Drawn at the article's end and written into its `FAQPage` structured data, from the same entries. |
| `draft` | no | `draft: true`, on one line: shown by `pnpm docs:dev` with a "Draft" mark, left out of the production build, the index, the topic pages, the feeds, the sitemap, `llms.txt` and the search. |
| `cover` | no | `{ variant: 2 }` (1 to 12) draws the topic's cover from another throw of the slug; `{ component: Name }` draws a component the theme registers instead. |
| `order` | no | Where the article stands in the blog: a whole number from 1, each used once. Lower comes first: the lowest is the feature, then the cards, then each pillar's list. An article without one comes after those with one, by title. |

A title or description has no `: ` unless it is quoted (YAML would read a second key). An unquoted
`date: 2026-12-11` is fine. The articles are published together and read in the blog's order, so
no page shows a date: only the reading time.

**The body.** Markdown, starting at `##` (the title is drawn from `title`), with no heading that
skips a level. Write a section's heading as the question it answers where it reads naturally
("What does a coding agent see in a running app?"): the design draws it to be read as one. Tables
for anything with two or more dimensions; each row should make sense quoted alone. Samples are
checked by `pnpm docs:check` as a docs page's are, and `<<< @/../recipes/...#snippet` imports a
tested one.

**Figures.** An article may use any component the docs register: the live stages
(`<LiveStage chapter="why" />`), the benchmark races and charts (`<BenchRaces>`, `<SizeChart>`), the
step drawings, `<CodeCompare>`. A component that draws a figure goes inside a `<BlogFigure>`, whose
`caption` (on its first line) says what it shows; the article's Markdown copy says that sentence in
its place. A picture is a `<BlogFigure>` too, with its size, so nothing moves as it loads (Markdown's
`![]()` is refused):

```html
<BlogFigure caption="One write, and what it woke up." wide>
  <LiveStage chapter="why" />
</BlogFigure>

<BlogFigure caption="What the agent read." src="/blog/images/agent-read.png" alt="..." width="1200" height="700" />
```

A figure in a sentence is a component that reads it from the repository (`<AddedSize />`,
`<BenchGap />`, `<BenchSampleCount />`), never a typed number; the Markdown copy links to where it
is measured.

**The pictures.** The cover is drawn by the site from the slug and the topic, or is the article's
own (below, "Illustrating an article"); nobody draws a picture file by hand. After writing an article, and after changing its title, topic or `cover`, run
`pnpm docs:blog-images` (it needs the Chrome the benchmarks use) and commit what it writes: the cover
(`docs/public/blog/covers/<slug>.svg`), the share image (`docs/public/blog/share/<slug>.png`) and
`docs/.vitepress/theme/blog/articles/<slug>/share-image.json`, which records what it was drawn from.
`pnpm docs:check` fails, without Chrome, when one is missing or was drawn from an older title,
topic or cover.

**Previewing.** `pnpm docs:dev`, then `/blog/<slug>`. A draft is shown there, marked. The feeds and
the Markdown copies are written by the production build only: `pnpm docs:build` and
`pnpm docs:preview` to see them.

**Publishing.** Remove `draft: true` (or set it to `false`), set `date` to the day it ships, give
it its `order`, run
`node docs/scripts/build-llms.mjs` (the blog's section of `llms.txt` lists every published article)
and `pnpm docs:check`, and commit with a `docs(blog): ...` title, which releases nothing.

**An author or a topic.** Each author with a published article has a page of their own,
`/blog/authors/<id>`, which the article's byline leads to. A person is one entry in `authors.ts` (`kind: 'person'`, a name, a role, a
bio of one or two sentences, their links, and a square portrait under `docs/public/blog/authors/` if
they want one: without it their initials are drawn). A topic is one entry in `topics.ts`: an id that
becomes its address, a name, a description of 110 to 160 characters (its page's lede and meta
description), the motif its covers share, and the two or three docs pages its articles lead into. A
topic's page exists once one of its articles is published.

**The checks.** `pnpm docs:check` (the contract, the components, the pictures, every link, and
that `llms.txt` and `robots.txt` are up to date), then `pnpm docs:build` (which reads the built
site for every page's tags, the blog's canonical links and the absence of drafts), and
`pnpm vitest run tests/docs.blog` for the blog's own parts.

**A crawler.** `robots.txt` names the crawlers of the AI products from one list,
`docs/.vitepress/crawlers.ts`, each token as its vendor's own documentation gives it. Add one to its
vendor's line (or a line for a new vendor, with the page that documents it), then run
`node docs/scripts/build-robots.mjs`.

### Illustrating an article

An article is illustrated with three things, all read from the repository: its own animated
cover, its visuals (drawings that play in captioned steps) and the figures in its sentences.
Everything an article shows of a running app is captured from the MCP server built from this
repository, never typed. `docs/blog/your-ai-coding-agent-is-programming-blind.md` is the finished
example; copy its shape.

**An article's files, and the kit's.** Everything an article owns is under its slug, and the
site finds it by its folder: adding an article edits no file another article also edits. Its files:

| File | What it is |
| :-- | :-- |
| `docs/blog/<slug>.md` | The article. |
| `recipes/blog/<slug>/` | Its runnable code, the exact files the capture ran, with `// #region` marks for the lines the page shows, and a test beside them that holds what the article says of its capture. `pnpm recipes:check` type-checks the JavaScript and runs the test. |
| `docs/scripts/blog-captures/<slug>.mjs` | Its scenario: the runs (an app in `recipes/blog/<slug>/` each), the libraries whose versions are recorded, the calls the agent's side makes, and the snippets the page quotes. |
| `docs/.vitepress/theme/blog/articles/<slug>/captured/` | What `pnpm docs:blog-captures` wrote: `capture.json` (every run's screen output and every tool call with what the server returned, and what it was captured with) and the quoted snippets. Never edited by hand. |
| `docs/.vitepress/theme/blog/articles/<slug>/story.ts` | The capture read as the article's story: its events, its screens, its figures. |
| `docs/.vitepress/theme/blog/articles/<slug>/visuals.ts` | Its visuals' data, built from the story. |
| `docs/.vitepress/theme/blog/articles/<slug>/illustration.ts` | Exports `illustration`: the article's key, its figures and its visuals. Found by its folder. |
| `docs/.vitepress/theme/blog/articles/<slug>/cover.ts` | Exports `cover()`, its own cover. Found by its folder. |
| `docs/.vitepress/theme/blog/articles/<slug>/share-image.json` | What its share image was drawn from, written by `pnpm docs:blog-images`. |
| `docs/public/blog/covers/<slug>.svg`, `docs/public/blog/share/<slug>.png` | Its cover file and share image, written by `pnpm docs:blog-images`. |

Everything else is the kit, shared by every article: the kinds of visual (`theme/blog/visuals/`),
the cover vocabulary (`theme/blog/covers/`), the figure names (`theme/blog/facts.ts`), the readers
of a capture and of the articles' folders (`theme/blog/articles/*.ts`), the capture command
(`docs/scripts/capture-blog.mjs`, `docs/scripts/blog-captures/session.mjs` and `run.mjs`), the
scripts and the checks. An article that needs a new kind of visual, a new figure name or a new
piece of the vocabulary asks for a change to the kit; its writer does not make it in the
article's change.

**Capturing.** Write the app into `recipes/blog/<slug>/` and the scenario beside the others, then:

```bash
pnpm build                                  # the server and the package the app imports
pnpm docs:blog-captures <slug>              # every article with a scenario, without a slug
```

Each run is its own process (an app has one MCP session per program). It starts `dist/cli.js mcp`
on a free port, lets the scenario's script make its calls over stdio as an agent's client does,
and writes what came back. The app turns its session on as the docs write it, with no port:
`docs/scripts/blog-captures/default-port.mjs` sends what it posts to the default port to the run's
server instead, in the run and in every Node process the run starts, so a capture never reaches a
server of yours on that port. A process that needs the port itself reads `ROCKET_STATE_PORT`. No model takes part, and the page says so where
it shows the calls. Ids, times and cursors are kept as the server returned them: they change with
every capture, so the page reads every one of them from the capture (through `<Fact>`, a visual or
a quoted snippet), and a new capture changes the text and the drawings together. `pnpm docs:check`
fails while an article with a scenario has no capture, or has one made with another release than the
one whose source this is: the newest release tag whose `src/` is the working tree's
(`docs/scripts/blog-release.mjs`; `version` in `package.json` stays the series' first). It needs
the tags, and says so in a checkout without them (`git fetch --tags`).

**Figures in a sentence.** `<Fact name="..." />` puts a figure read from the repository in a
sentence; the Markdown copy writes the figure itself. A name the site does not know fails
`pnpm docs:check`. The names (`docs/.vitepress/theme/blog/facts.ts`):

| Name | The figure |
| :-- | :-- |
| `mcp.port` | The port the server listens on by default |
| `mcp.eventLimit` | The events it keeps by default |
| `mcp.tools` | How many tools it lists |
| `size.<entry>` | An entry's gzip limit, as `.size-limit.json` sets it: `size.rocket-state`, `size.rocket-state/adapters/zustand` |
| `releases.<lines>` | Releases tested, from `compatibility/verified.json`: `releases.zustand`, `releases.react`, `releases.redux,redux-toolkit` (the line ids are `.github/scripts/compatibility/lines.ts`'s) |
| `releases.all` | Releases tested, every library together |
| `bench.led.speed`, `bench.tests.speed`, `bench.led.memory`, `bench.tests.memory` | The benchmark headline's counts, by the headline's own rule (`components/benchHeadline.ts`) |
| `bench.libraries`, `bench.samples` | The libraries measured against, and the runs behind every bar |
| `<key>.<name>` | An article's own figure, from its capture (`blind.loadedAfterClick`) |

**Visuals.** `<BlogVisual id="<key>.<name>" />` draws one of the article's visuals, between
paragraphs. Each kind takes typed data (`docs/.vitepress/theme/blog/visuals/types.ts`) and plays as
captioned steps in the docs' `StepFrame`: it moves only while it is on screen, rises in the first
time it is scrolled to, can be paused and stepped with real buttons, and under reduced motion
does not move by itself and shows each step as it ends. Its first frame is in the page's HTML at
its final size: a step only fills, lights or shows what is already in place. The Markdown copy
writes it as text (`visualMarkdown.ts`).

| Kind | Draws | Its data |
| :-- | :-- | :-- |
| `matrix` | Rows against columns, filled a column or a row at a time, the row the story is about lit: suspects against what each would leave, tools against what each reads | `corner`, `columns`, `rows` (a label and one cell per column: a `yes` or `no` mark, or a text; backticks mark code), steps of `rows` and `columns` shown, `lit` rows, `isQuiet` |
| `timeline` | Events on a time axis, a cursor on a spring running to each, what each changed above it and the screen below; several runs stacked on one scale for two versions of a program | `unit`, `from`, `to`, an `origin` marker and an `arrow`, `runs` of events (`at`, `label`, `changes`, `badge`, `isCulprit`), steps of events `reached` per run and a `focus` |
| `console` | An agent's console: the prompt typed, each tool call and its result, the lines the story is about lit | `prompt` (left out when nothing was typed: no prompt row is drawn), `note` (who made the calls), `entries` (`tool`, `args`, result `lines`, `lit` lines, `trimmed`: what was left out), steps of `calls` shown and `isLit` |
| `flow` | Who talks to whom: the app, the reader's machine and the agent in three columns, links drawn one at a time | Built by `whoTalksToWhom({ client, library, store, browserTool })` (`visuals/whoTalksToWhom.ts`), so each tutorial draws it with its own parts |

Every kind also has `title` (the frame's name), `alt` (the whole drawing in one sentence) and
`source` (where its data come from, in small type under it).

A drawing no kind makes needs no change to the kit: put a Vue component in the article's folder
(`articles/<slug>/<Name>.vue`) that draws itself in `StepFrame` with the captions of its data
(`docs/.vitepress/theme/blog/articles/the-sample-article/ThreeLights.vue` is the smallest), and give
it a visual of kind `drawing`: `component` (the file's name without `.vue`), `markdown` (what it
shows, for the Markdown copy), `title`, `alt` and `steps`. `<BlogVisual>` finds the component by
its file name. It keeps the kit's rules: a step changes only colour and opacity, and nothing
moves under reduced motion.

**The cover.** An article's own cover is a pure function that returns one `<svg>` with its
animation inside it, in its own `<style>`, so the same file plays through an `<img>` in a card and
in the article's header with no script. It tells its story once, in about six seconds, then holds
still on its last frame (the stars twinkle). That last frame is its rest: what a reader who asked
for less motion sees, and what the share image shows, so it must read as a still. It is drawn
from the vocabulary in `docs/.vitepress/theme/blog/covers/`:

| Module | Draws |
| :-- | :-- |
| `scene.ts` | The stage: the hero's sky (dot grid, stars, warm light), the globe's horizon, the `<svg>` and its `<style>` |
| `palette.ts` | The night and the light palettes, and the type faces a picture file can count on |
| `windows.ts` | An editor window whose lines can be lit, a browser window with a page, a terminal |
| `orbit.ts` | An orbit, events on it as satellites or as a library's tile, a beam that draws itself, a pulse that travels |
| `glyphs.ts` | A cart, a fuel cell, a lock for a redacted value, a cloud, a rocket |
| `timing.ts` | `storyMotion` (a movement from its first frame to its rest, the element drawn at rest) and `quietLoop` (a loop after the story that begins and ends at rest) |

Put it in the article's folder as `cover.ts`, then run `pnpm docs:blog-images`, which writes the
picture file and draws the share image from the rest. Without a cover of its own an article keeps the one
drawn from its topic.

**What the articles had to work out.**

- *A scenario knows its run* from the command line: `run.mjs` is started as `run.mjs <slug> <run>
  <output file>`, so `drive(session, startApp)` reads `process.argv[3]`, and `snippets(record)`
  reads `record.name`.
- *TypeScript and JSX recipes run as they are written.* The scenario registers a hook
  (`register` from `node:module`) that hands Node what `ts.transpileModule` makes of a `.ts` or
  `.tsx` file of the article's folder, and nothing else
  (`docs/scripts/blog-captures/why-we-built-rocket-state.mjs`); a test runner it starts gets the
  same hook through `--import`. The page imports the `.ts` file with `<<< ...#region`, so the
  reader sees TypeScript, never a JSDoc cast.
- *A reader's `node:test` file is `*.spec.*`* (`cart.spec.tsx`): `pnpm recipes:check` runs only
  `*.test.*` files, with Vitest, and the article runs the spec as the reader does.
- *`recorded/` holds a record of a run no command can repeat* (a session a person drove, a CI
  run). It is never edited, the page says it was recorded by hand, and what an article reads of it
  is derived into `captured/` by the scenario.
- *An article's key is unique across the blog* (`blind`, `vis`): figures and visuals are found by
  the first article with that key.
- *A cover's imports load in plain Node*: `pnpm docs:blog-images` imports `cover.ts` without Vite,
  so it and what it imports (`story.ts`, the capture) use relative paths with their extension and
  JSON with `with { type: 'json' }`, no alias and no `import.meta.glob`.
- *The frontmatter is plain text*: the title, the description, the takeaways and the FAQ are also
  meta tags, feeds and structured data, so they hold no Markdown, no inline code and no HTML.

**From a draft.** A draft's tokens become: `[[FIGURE: what | where | value]]` a `<Fact>` (a name
above, or a figure the article's story adds); `[[ARTICLE: NN | text]]` a link when that article is
in `docs/blog/`, its text alone when it is not yet; `[[CODE: files]]` the runnable example in
`recipes/blog/<slug>/` with the page showing its essential lines through `<<< ...#region`. A
draft's VISUALS part becomes the cover and one `<BlogVisual>` each.

**The checks.** `pnpm docs:check` (figures, visuals, captures and pictures), `pnpm recipes:check`
(the code, and what the article says of its capture), `pnpm vitest run
tests/docs.blogIllustrations.test.ts` (every visual's steps stay inside its data, every cover
rests on its last frame), and `pnpm docs:build`.

### Versions of the docs

The site holds one version of the docs per major version of the package. The newest is built from
`main` and served at the root; each older one is built from its own release tag and served under
`v/<major>/` (`rocket-state.com/v/1/learn/install`). Every page has a version menu in its header
(not the home page), and every page of an older version says so above its title, with a link to the
same page in the newest version. A version is a whole build of the site from its tag, not a copy of
its Markdown, because a page is more than its text: its live demos run that release's source, and
its figures and samples are that release's.

**Cutting a version: nothing to do.** semantic-release tags every release (`v2.0.0`), and
`release.yml` then runs `deploy-docs.yml`, whose `pnpm docs:build:versions` reads the tags. When
`2.0.0` is released, the root shows 2.0 and the newest `v1.*` tag is built into `v/1/`. A later
`v1.*` release (from a maintenance branch) replaces that build. CI builds every older version from
its tag at every deploy: the deploy holds the Cloudflare token, so it restores no Actions cache,
which any job of `main` could have written (`ARCHITECTURE.md`, "Release compatibility checks").

**Pre-releases** (`v0.1.0-alpha.3`, `v0.1.0-beta.1`) are never kept as an older version: each is
replaced by the next, at the root, where the header names its stage (`v0.1 alpha`, then
`v0.1 beta`, then `v0.1` once `0.1.0` is released). While only alphas exist the site has one
version and the menu lists it alone. A pre-release of a later major (`2.0.0-beta.1` on `main`)
is shown at the root in the same way, and the newest release of the major before it is built
into `v/<major>/`, as for any release.

What decides the versions is `docs/.vitepress/versions.config.json`:

| Field | What it does |
| :--- | :--- |
| `granularity` | `"major"`: one older version per major (`v/1/`, built from the newest `v1.*` tag). `"minor"`: one per minor (`v/1.4/`). Every `feat:` commit releases a minor, so minors would come quickly. |
| `removed` | Versions to take off the site, as their path names them: `["1"]`, or `["1.4"]` with minors. The build is deleted at the next deploy and the menu stops listing it. |
| `rebuild` | A number. Raise it by one to build every older version again from its tag, instead of taking it from the local cache (after a change to how versions are built, say). CI keeps no cache and always builds them. |

- **Removing a version:** add it to `removed`, commit (`docs: ...`), and the next deploy leaves it
  out. Links to it then reach the site's 404 page.
- **Rebuilding:** run the `Deploy Docs to Cloudflare Pages` workflow by hand: CI builds every
  older version afresh. Locally, raise `rebuild` or delete `node_modules/.cache/rocket-state-docs`.
- **Trying it locally:** `pnpm docs:build:versions` builds the newest version and every older one
  into `docs/.vitepress/dist` (each older one in a `git worktree` of its tag, with its own
  `pnpm install`; finished builds are kept in `node_modules/.cache/rocket-state-docs`), and
  `pnpm docs:serve:site` serves the result as Cloudflare Pages does, at `http://127.0.0.1:4179/`.
  `node docs/scripts/build-versions.mjs --plan` prints which versions it would build, from which tag.
- A tag whose tree has no `docs/.vitepress/docsVersion.ts` predates versioned docs and is left out
  (the script says so).

Rules for the files involved. `docs/.vitepress/theme/versions.ts` describes `versions.json`, the
list every build reads from the site root at run time: builds are never rebuilt, so a field of it
may be added but never renamed or given another meaning. An older version is kept out of search
results (`noindex`, no sitemap, no canonical link), has no home page of its own (its root and its
site title lead to its first doc page), and does not carry `llms.txt`, which describes the newest
version only, or `_redirects`, which Cloudflare Pages reads from the root alone.
