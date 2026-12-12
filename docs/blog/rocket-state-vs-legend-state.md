---
title: 'Rocket State vs Legend-State: Fine-Grained Reactivity'
description: 'Same app, same writes, both libraries: which components re-render, how derived values, writes and persistence differ, and where each fits best.'
date: 2026-12-11
author: rocket-state-team
topic: state-management
keywords:
  - Legend-State alternative
  - Legend-State
  - fine-grained reactivity
  - React state management
  - observables
  - persistence
  - render counts
  - MCP
takeaways:
  - In a matched 20-row todo app on React 19.3.1, Rocket State and Legend-State 2.1.15 and 3.0.0-beta.48 ran the same component bodies for all eleven writes we made, so fine-grained rendering is not what separates them in this app.
  - A write changes the object you hold in Legend-State and builds a new one in Rocket State, which is why React.memo and history stacks can compare values with === in Rocket State.
  - Legend-State has a sync and persistence engine with plugins, retries and offline queues; Rocket State has persist() and computed pods, and an offline-first app can keep that engine and read it into pods with useSyncedPod().
  - Rocket State's stored benchmark rows are ahead of Legend-State on most rows; Legend-State 2 has the lower mean on bytes, first paint and React-binding size, where Rocket State's engine spends bytes on per-field tracking.
  - A coding agent can read a Legend-State observable through an adapter without a migration, and a Rocket State pod can also report an origin for each write and the change that woke each reaction.
faq:
  - question: Does Rocket State replace Legend-State's sync engine?
    answer: "No. Rocket State has persist() with a small storage interface and asyncPod() for requests. Offline queues, retries and server plugins are Legend-State's: an offline-first app can keep them there and read the observable into a pod with useSyncedPod()."
  - question: Can both libraries run in one app?
    answer: Yes. The migration guide shows a bridge in each direction, and the MCP session reports observables and pods side by side.
  - question: Does the agent adapter change a Legend-State app?
    answer: It listens with onChange, reads with peek() and imports nothing of Legend-State. A lazy observable is activated as soon as it is connected, even with no session on, so put the call behind a development check.
order: 27
---

Rocket State and Legend-State solve the same problem in nearly the same way. State is the information an app remembers, such as a user's name or a list of todos. When one piece of it changes, only the part of the screen that shows that piece should update. Both libraries give every key of your state its own subscription, so that `app$.user.name` is a value you can read, write and watch on its own.

If you already use Legend-State, the useful question is what moving a screen, or adding the other library beside it, would change. We build Rocket State. We ran the same app on both, counted renders, and took every speed and size figure from the repository's stored benchmark results. The short answer: in our run the same components re-rendered. The differences are in how values are written, derived and saved, in size and release series, and in what a coding agent (an AI tool that edits and runs your code) can read.

## What do Rocket State and Legend-State have in common?

Both libraries hold state in a reactive value, with a child value for every key. Legend-State calls it an observable and Rocket State calls it a pod. A computed value is one derived from others, and Rocket State's satellite is a function that re-runs when the pods it read change. Both read with `.get()`, read without subscribing with `.peek()`, and write with `.set()`. Both track what a function reads, so there is no dependency list to keep in sync. Both render a changing value inside a small component (<code>&lt;Memo&gt;</code>, <code>&lt;Satellite&gt;</code>) and a list as one row per item (<code>&lt;For&gt;</code>, <code>&lt;Satellite.Each&gt;</code>).

Legend-State's documentation states the same goal ([Fine-Grained Reactivity](https://legendapp.com/open-source/state/v3/react/fine-grained-reactivity/)). The rest of this article is about what is left once that is equal.

## Which Legend-State version are we comparing?

Legend-State has two live lines, and the answer depends on which one you run. On npm its `latest` tag is 2.1.15, its `beta` tag is 3.0.0-beta.48 and its `next` tag is 3.0.0-next.1. Legend-State's documentation recommends version 3 for new projects and says it may change before its final release. We ran 2.1.15 and 3.0.0-beta.48, the same two the repository's benchmarks measure, and not `next.1`.

The differences that matter for this comparison:

| | Legend-State 2.1.15 | Legend-State 3.0.0-beta.48 |
| :-- | :-- | :-- |
| Read a value in a component | `useSelector()` | `useValue()`; `useSelector()` and `use$()` still work and are marked for removal in the docs |
| Derived value | `computed(() => ...)` | `observable(() => ...)`; `computed` is kept for now |
| Save to storage | `persistObservable()` | `syncObservable()` or `synced()` with a `persist` option |

The rows come from [Changes from v2 to v3](https://legendapp.com/open-source/state/v3/other/migrating/) and the [React API page](https://legendapp.com/open-source/state/v3/react/react-api/). In the `beta.48` package we read, `useValue` is exported as an alias of `useSelector`. The adapter that reports Legend-State to a coding agent works on both lines, and the repository records every release from <Fact name="legend.range2" /> and from <Fact name="legend.range3" /> as tested.

## Do they re-render the same components?

With matching code, yes: the same component bodies ran for all eleven writes we made. We built one small app three times: a user's name, a theme badge, 20 todo rows and a count of todos left. Each uses its library's own idiom: a hook where the component needs the value, a leaf component where it only appears on screen, a keyed list, a computed for the count, and a per-row selector for the selection. It ran in jsdom (a browser simulated in Node) under React's `act()`.

Here is the Rocket State row component. The full example is in the repository.

<<< @/../recipes/blog/rocket-state-vs-legend-state/rocket-app.tsx#row

<RecipeSource path="blog/rocket-state-vs-legend-state" />

The Legend-State row is the same with `useSelector(item$.done)` (`useValue` in version 3) and <code>&lt;Memo&gt;{item$.title}&lt;/Memo&gt;</code>, listed with <code>&lt;For each={app$.todos} item={Row} /&gt;</code>. `bump()` is a counter in the body of a component, and `Probe` is a React <code>&lt;Profiler&gt;</code>. We count renders and commits, never time. After each write we cleared the counters and read them back:

| Write | What rendered, in all three libraries |
| :-- | :-- |
| 1. Rename the user | The name leaf in the header only |
| 2. Switch the theme | The theme badge |
| 3. Edit todo 3's title | Todo 3's title leaf only |
| 4. Tick todo 3 done | Row 3 and the "left" count |
| 5. Select todo 5 | Row 5 |
| 6. Select todo 7 | Rows 5 and 7 |
| 7. Push todo 21 | The new row 21 and the count |
| 8. Remove todo 10 from the middle | The count; no row body ran |
| 9. Three writes in one batch | The name leaf, the theme badge and todo 4's title leaf, once each |
| 10. Swap todos 1 and 18 | Rows 1 and 18 |
| 11. Rename to the name it already has | Nothing |

<BlogVisual id="legend.writes" />

Across all eleven writes the list container and the app did not render again. One leaf differed: on the removal, Legend-State 3.0.0-beta.48 also committed the title leaf of the last row, and no component body ran for it. This is a count from one app, not a verdict: matched idioms gave the same render boundaries, and you can check yours the same way.

A plain `.get()` in a component body behaved alike too: in our run it did not subscribe the component in Rocket State, and in Legend-State it did only inside `observer()`. Legend-State's React API page says calling `get()` directly in a component has been discouraged since 3.0.0-beta.20 in favour of `useValue()`. Rocket State's rule is to read with `usePodValue()` or inside <code>&lt;Satellite&gt;</code>.

## How do derived values, writes and saving differ?

This is where the libraries differ. Each row below is a design choice, and what each buys is in the row.

| | Legend-State | Rocket State |
| :-- | :-- | :-- |
| Derived value | A function in an observable; writable through `linked({ get, set })` | `pod(() => ...)`: lazy, memoized, glitch-free (a diamond of two computeds on one source runs the reader once), read-only; [a recipe](/recipes/state#two-way-computed) adds a `linked()` you can write to |
| Batch writes | `batch()` or `beginBatch()`/`endBatch()` | `launchPods()`; every `.set()` is already one |
| Arrays | Looping and mutating methods on the observable, `assign()`, `delete()` | `.push()` and `.remove(predicate)`; anything else is a `.set()` with a new array |
| A held value after a write | The same object, changed in place | A new object; untouched branches are shared |
| Save to the device | `syncObservable` or `synced`, with plugins for localStorage, IndexedDB, MMKV, AsyncStorage and SQLite | `persist('key')` with any `localStorage`-shaped storage |
| Sync with a server | Built in: retries, offline changes, pending-change tracking | The data layer you choose, read into a pod with `useSyncedPod()` |
| Loading data | An async observable, `synced({ get })` | `asyncPod()`, where only the newest request writes |

The row to look at is "a held value after a write". We ran the same lines on each library:

<<< @/../recipes/blog/rocket-state-vs-legend-state/snapshots.ts#held

<<< @/.vitepress/theme/blog/articles/rocket-state-vs-legend-state/captured/snapshots.txt

<BlogVisual id="legend.held" />

Legend-State's observables are proxies over your data, and `.get()` hands back that data, so a held object changes under you. A Rocket State pod builds a new object for each level on the path to the change and shares the rest, so `React.memo`, dependency arrays and an undo stack compare values with `===`. Legend-State avoids the copy. Rocket State [pays a copy per written level](/why/trade-offs#copies) and in return a value you kept never changes.

Saving a setting looks the same on both. We ran each against jsdom's `localStorage`:

<<< @/../recipes/blog/rocket-state-vs-legend-state/persist.ts#setups

After `theme.set('light')` each stored `{"theme":"light","fontSize":14}` and read `light` back after a reload. Legend-State's engine goes on into retries, offline queues and server plugins; `persist()` stores the whole root value under its key and reads it back after a reload.

## What does the stored benchmark say?

Rocket State's stored results are ahead of both Legend-State lines on most rows. They come from the repository's [benchmark report](/why/report), recorded for Rocket State against Legend-State 2.1.15 and 3.0.0-beta.48, in real Chrome on one machine (<Fact name="legend.machine" />), with the official krausest steps. The report states what it covers: one machine, a puppeteer harness with its own trace rule, and a workload that is a table of rows. The rows are the stored results, and your own app is the measurement that matters for your app.

| Row (lower is better) | Rocket State keyed / Legend-State 2.1.15 / Legend-State 3.0.0-beta.48 |
| :-- | :-- |
| Create rows (ms) | <Fact name="legend.run1k" /> |
| Partial update (ms, 4x CPU slowdown) | <Fact name="legend.partial" /> |
| Select row (ms, 4x CPU slowdown) | <Fact name="legend.select" /> |
| Remove row (ms, 2x CPU slowdown) | <Fact name="legend.remove" /> |
| Create many rows (ms) | <Fact name="legend.create10k" /> |
| Memory with 10,000 rows (MB) | <Fact name="legend.memory10k" /> |

The report records every row, including those where Legend-State 2 has the lower mean: <Fact name="legend.behindRows" />. The bundles differ by what you import:

| Bundle, gzip | Rocket State / Legend-State 2.1.15 / Legend-State 3.0.0-beta.48 |
| :-- | :-- |
| Core, minimal usage | <Fact name="legend.coreMinimal" /> |
| Core with localStorage persistence, minimal usage | <Fact name="legend.persistMinimal" /> |
| Core plus React bindings, `export *`, `use-sync-external-store` bundled | <Fact name="legend.reactBundled" /> |

So Rocket State's core is smaller and its React bindings are larger than Legend-State 2.1.15's. The "added to the same app" table puts the whole bundle at <Fact name="legend.addedToApp" />. The [trade-offs page](/why/trade-offs#bytes) puts those bytes down to the engine: per-field tracking, computed pods, and React bindings built for concurrent rendering.

## What can a coding agent read from each?

A coding agent can read a Legend-State observable without you changing libraries, and a Rocket State pod can report more. Both report to one local server, `npx rocket-state mcp`, which an agent calls through MCP (the protocol an AI tool uses to call outside tools). We ran both in one session. A script, not a model, made the tool calls, and what follows is what the server returned. The Legend-State cart is reported by the adapter, one function call beside the observable:

<<< @/../recipes/blog/rocket-state-vs-legend-state/agent-session.ts#report

Our script pushed a second item (`cart$.items.push(...)`), and the server's `wait_for_event` reply held this event, with one for the computed beside it:

<<< @/.vitepress/theme/blog/articles/rocket-state-vs-legend-state/captured/agent-legend.json

An origin is a name the app passes with a write. A Rocket State pod written with one, and watched by a labelled satellite, gave two events for one write:

<<< @/.vitepress/theme/blog/articles/rocket-state-vs-legend-state/captured/agent-pod.json

<BlogVisual id="legend.agent" />

These are different things. The adapter reports what changed and where, and Legend-State names no action, so the event has none. The pod adds the origin the app passed, and `triggeredBy` says which path woke the satellite. For a synced Legend-State 3 observable the adapter also reports where loaded data came from and the sync state. After the server refused a save, the same session returned this:

<<< @/.vitepress/theme/blog/articles/rocket-state-vs-legend-state/captured/synced-loaded.json

That was from `list_events`, for the first load. Then our script added a todo, and the `wait_for_event` reply held these events, among others:

<<< @/.vitepress/theme/blog/articles/rocket-state-vs-legend-state/captured/synced-refused.json

The todo is on the screen, the server refused it, and the change is still queued: a screenshot does not show that. On Legend-State 1.10 to 2.x the origin needs `loadingState: internal.globalState` handed to the adapter. The adapter does not write to an observable, but it activates a lazy one as soon as it is connected, so keep it behind a development-only check. Details are in the [Legend-State guide](/libraries/legend-state/). More on connecting other libraries: [How to give AI visibility into MobX, Jotai and Valtio applications](/blog/mobx-jotai-valtio-ai-visibility).

## Where does each fit best?

Legend-State fits best when your app depends on its sync engine or persistence plugins (offline-first, Supabase, Keel) or on writable computeds, and the repository's migration guide says the same. It also offers reactive `$` props, <code>&lt;Show&gt;</code>, <code>&lt;Switch&gt;</code> and a Babel plugin. Rocket State fits best when you want values that never change under you, an agent that reads origins and what woke each reaction, and the smaller core. It ships as `0.1.0-alpha` pre-releases, so pin the exact version you try; Legend-State 3 is still a beta. Either way, run the counts above on your own app first.

<BlogVisual id="legend.choose" />

## What does moving one screen cost?

Little for the code, more for sync. `observable()` becomes `pod()`, and `.get()`, `.peek()` and `.set()` stay. `observe()` becomes `satellite()`, `when()` becomes `liftoff()`, `batch()` becomes `launchPods()`, <code>&lt;Memo&gt;</code> becomes <code>&lt;Satellite&gt;</code> and <code>&lt;For&gt;</code> becomes <code>&lt;Satellite.Each&gt;</code>. Array methods other than `push` become `.remove()` or a `.set()`. A synced observable has no equivalent: keep it in Legend-State and read it into a pod with `useSyncedPod()`. Both libraries run in one app, so you can move one screen, test it, and stop. The side-by-side guide is [Coming from Legend-State](/from/legend-state).

For render boundaries in general, see [React state management without unnecessary re-renders](/blog/react-state-without-unnecessary-re-renders); for the other libraries measured on one benchmark, [the full benchmark](/blog/react-state-management-benchmark).

To try it without leaving Legend-State, add `reportLegendObservable()` to one observable and ask your agent what a click changed: [Connect your Legend-State observables](/libraries/legend-state/setup). To try the engine on one new screen, start with [Build something in 5 minutes](/learn/quickstart).
