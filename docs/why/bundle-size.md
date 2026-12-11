---
title: Bundle size
description: What Rocket State adds to an app in bytes, what those bytes are, and why you ship only what you import.
---

# Bundle size

<p class="lede">You ship only the parts of Rocket State you import, and every part is held to a size limit that fails the build if it is passed. The whole library, as an app uses it, adds <AddedSize /> of gzip.</p>

## You ship what you import {#entry-points}

Seven entry points for the library, each built separately. An app that never fetches does not ship `asyncPod`; an app with no React ships the core alone. Inside the core, persistence comes with the [`persist()`](/learn/state/persist#persist) you import: an app that keeps nothing in storage does not ship it. So it is with [ref pods](/learn/react/ref-pod#refpod): an app that never calls `refPod()` or `useRefPod()` ships none of their code. And a pod per entry of a `Map` or a `Set` comes with [`enableMapsAndSets()`](/learn/state/maps-and-sets#enablemapsandsets), an entry of its own: an app that never imports it ships none of that code.

<EntryPoints />

- **The core is shipped once.** The figures do not add up: an app that imports all seven ships the core a single time.
- **The limits are for importing everything from an entry.** The package declares `"sideEffects": false`, so a bundler drops what you do not use.
- **No dependencies.** Nothing else is installed with it, so nothing else is added to your bundle.
- **The limits cannot creep.** A change that pushes an entry over its limit fails CI.

See [Install](/learn/install) for what each entry point exports.

### The adapters {#adapters}

An app that keeps its state in Redux, Zustand, MobX, Valtio, Jotai, Recoil, Legend-State, XState, TanStack Query or React's own hooks reaches the MCP server through eleven more entry points: one switch, and one per library. They ship none of the engine: an app of the switch and one adapter carries the sender and that adapter, and no pod, no satellite, no tracking.

<AdapterEntries />

- **Nothing that sends in production.** Turn the session on and connect your stores behind a build-time check, and a production build carries none of the session and none of its sender. Of the adapters only React's hooks stay, because your components call them. See [Out of your production build](/agent/production#react-hooks).
- **The same limits.** Each adapter is held to its own limit, which fails the build if it is passed.

## What the bytes are {#whats-inside}

A pod per field with no selectors to write. List rows that do not subscribe one by one. Computed pods and the React bindings. These are the parts that put Rocket State first on the speed tests, where its bytes are spent once and earn on every interaction after. See [Speed, memory and startup](/why/speed).

## Next to nine other libraries {#added}

Each bar is the gzip size of a library's benchmark app minus the size of the same app written with React alone: what the library adds when used the way its own documentation recommends.

<BenchRaces :tests="[['added-size', 'What each library adds to the same app']]" />

Rocket State sits in the middle of the ten: lighter than Redux Toolkit, Legend-State v3, MobX and Recoil, with <AddedSize smaller /> smaller stores above it.

::: details How the sizes are measured, and why two tools give two figures

The limits in the picture above and the sizes in the chart are measured by different tools, so they do not match to the byte.

| | The CI limits | The chart and the benchmark report |
| :-- | :-- | :-- |
| Tool | `size-limit` | esbuild, the same settings for every library |
| A kilobyte is | 1,000 bytes (kB) | 1,024 bytes (KB) |
| Measures | One entry of Rocket State on its own | Rocket State and each other library, the same way |

- **App sizes** come from `benchmarks/krausest/build.mjs`: every app is bundled by esbuild with the same settings (minified, production mode), then compressed with gzip level 9.
- **Entry-point limits** are checked by `pnpm size`, which bundles each built entry on its own.
- **Recoil** is measured against the plain React app on React 18.3.1, the version its app has to use.
- **Legend-State, entry by entry:** the closest library in design is compared entry by entry in [the full benchmark report](/why/report), under "Bundle and package size".

Run `pnpm bench:report` to regenerate every number on this page.

:::

<p class="next">Next <a href="/why/comparison">Feature comparison</a></p>
