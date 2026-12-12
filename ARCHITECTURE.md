# Architecture of Rocket State

How the engine actually works: the invariants each part relies on, what each of them costs, and
what was tried and not kept. Tests and new code must agree with this document, and a change that
alters an invariant updates it in the same commit. `AGENTS.md` holds the rules for contributors
(style, performance, the verification commands, commits); this file holds the reasons.

It is long because it is a record. Read the section for the part you are about to change, and
search it for the name of the function you are touching. Dates are when a rule was made or a
measurement taken; "tried and not kept" entries are there so that the same idea is not tried twice.

## Subpath Architecture

The package ships eighteen entry points: seven of its own and eleven for the adapters (the table is in `AGENTS.md`). The rules that keep them apart:

- The core (`src/*.ts` outside the subpath folders) must **never** import `react` or
  `react-dom`. `"sideEffects": false` depends on it.
- `react` and `react-dom` are `external` in tsup and must never be bundled. The package
  has **no runtime dependency**: do not add one (`use-sync-external-store` was removed;
  `src/react/syncExternalStore.ts` does its job on React 16.8 and 17).
- React support spans **16.8.0 through 19.x**. JSX uses the **classic** runtime
  (`"jsx": "react"`, `React.createElement`), because React 16.8 has no
  `react/jsx-runtime`. Never touch React private internals.
- **One copy of the engine per program** (2026-11-28). Every entry of `exports` asks three
  questions in this order: `module` (every bundler: the ES modules, for an `import` and a
  `require` alike), `node` (Node itself: `require` gets the CommonJS build and `import` gets
  `dist/<entry>/index.node.mjs`, which hands that same CommonJS build on), then plain `import` /
  `require`. Two copies are two engines: `restorePods()` of one resets nothing of the other.
  `scripts/write-node-entries.mjs` writes the Node files after tsup. They load the CommonJS
  build with `createRequire`, never with an `import` statement: Vite's dev server and Vitest,
  for a package they process themselves (a linked one, `noExternal`), cannot load a CommonJS
  file that way. It is also what lets Node `import` the React entry next to React 16.8 and 17.
  `tests/dist/packaging.mjs` checks all of it.
- Adding a subpath means updating `tsup.config.ts`, the `exports` map, `typesVersions`,
  `ENTRY_FOLDERS` in `scripts/write-node-entries.mjs`, `ENTRY_NAMES` in
  `tests/dist/packaging.mjs` (which fails when it and the `exports` map or `typesVersions` list
  other entries) and `.size-limit.json` together, and the maps of entries to source that tools
  read: `paths` in `tsconfig.json` and the three `recipes/tsconfig*.json`, the aliases in
  `recipes/vitest.config.ts` and `docs/.vitepress/config.ts`, `ENTRY_POINTS` in
  `docs/scripts/check-docs.mjs` and the list in `tests/skills.test.ts` (2026-12-04, found when
  `rocket-state/collections` and `rocket-state/collections/react` were added). An entry two
  folders down (`collections/react/`) imports a chunk as `../../chunk-*.js`, which
  `scripts/strip-bare-chunk-imports.mjs` matches too. In `exports`, `import` and `require` each have their own `types`
  (`.d.ts` and `.d.cts`): one `types` for both made every import an error in a TypeScript project
  that compiles to CommonJS with `node16`. `scripts/strip-bare-chunk-imports.mjs` runs after tsup
  and empties the lines that import a shared chunk for nothing, which esbuild warned about in
  every app.
- **The declarations the entries share are published once** (2026-12-05).
  `scripts/share-type-chunks.mjs` runs after tsup: it removes `dist/types-*.d.ts` (the same text
  as `types-*.d.cts`, 43 KB) and makes every entry's `.d.ts` import the `.d.cts` one, which an ES
  module may. Each entry keeps its own `.d.ts` and `.d.cts`. `Origin` and every other class or
  branded type of the shared file is then declared once in a program that imports the package in
  one file and requires it in another; `tests/dist/packaging.mjs` fails when TypeScript reads an
  ES module copy of it. Proven with TypeScript 4.7 to 7.0 in every resolution mode each has, and
  with the language service (the import an editor offers, hover) for an npm, a pnpm and a linked
  install; the one thing a user can see is that go-to-definition of a shared type opens the
  `.d.cts` file. Tried and not kept: every `index.d.ts` as `export * from './index.cjs'` (72 KB
  instead of 43): in a linked install an editor then offers
  `import { pod } from '../../dist/index.cjs'`.
- **No source maps are published** (decided 2026-12-05 after trials in consumer apps;
  `sourcemap: false` in `tsup.config.ts`). From 2026-11-30 they were published without the source
  in them, 367 KB of a package of 1,013 KB, and named `../../src/<file>.ts`, which the package
  does not ship. Tried in a consumer app with those maps: webpack with Create React App 5's
  `source-map-loader` rule printed one "Failed to parse source map" warning per source file (13
  for a small app, 60 for one that imports every entry); Vite's dev server warned for a linked
  package ("points to missing source files"); esbuild wrote the app's map without any text for
  the library's lines, where without our maps it carries the text of `dist/`. Their one use was a
  TypeScript file and line in Node with `--enable-source-maps` and in Vitest's traces, naming
  files nobody had. A stack trace and a debugger now show `dist/`, which is installed and not
  minified: **keep `dist/` readable.** No built file may name a map that is not beside it
  (`tests/dist/packaging.mjs` checks: a comment left behind makes webpack and Vite warn). The
  package went from 1,013,220 to 597,986 bytes unpacked, 98 files to 63, with the shared
  declarations above; the nine size rows did not move by a byte. Legend-State v3, Zustand, Jotai,
  Valtio and Recoil publish no maps either; MobX and Redux Toolkit publish maps with the source
  and `src/` beside them. Measured and not taken: maps for the ES modules only (the harm stays,
  825,885 bytes), line maps for the CommonJS build only (no harm, 685,925), a minified `dist/` and
  command with the maps kept (741,138); a published `package.json` without its development fields
  (4.6 KB, for a `prepack` step that rewrites the file) and chunks named by their hash alone (3.2
  KB).
- The package also ships one command, `rocket-state` (`"bin"`, `dist/cli.js`), with two
  subcommands: `mcp`, and `skills` (2026-11-26; see "Skills for coding agents" below). It is not a
  subpath: nothing in `src/mcp/` is importable by an app. It is
  built by its own configuration, `tsup.cli.config.ts` (for Node, **without** the shortened
  property names: its objects are JSON that other programs read), which `pnpm build` runs after
  the library's. It uses Node's own modules and nothing else.

## Bundle-size rule of thumb

Method and property names survive minification; function and variable names do not. Internal helpers
in `src/node.ts`, `src/computed.ts`, and `src/satellite.ts` are therefore module functions taking the
node as their first argument, not private methods.

Every entry has a gzip limit in `.size-limit.json` (`pnpm size`). Each limit is the next 0.05 kB
above what the finished feature it was last raised for measured, so the rows have almost no room:

| Row | Limit | Measured 2026-12-11 |
| :--- | :--- | :--- |
| core (`rocket-state`) | 6.35 kB | 6,332 bytes |
| core without `persist` | 4.95 kB | 4,928 |
| react (`rocket-state/react`) | 11.9 kB | 11,897 |
| reducer (`rocket-state/reducer`) | 4.9 kB | 4,874 |
| async (`rocket-state/async`) | 5.65 kB | 5,610 |
| devtools alone | 4.1 kB | 4,075 |
| core + devtools | 8.0 kB | 7,995 |
| collections (`rocket-state/collections`) | 7.1 kB | 7,057 |
| collections + react rows (`rocket-state/collections/react`) | 10.25 kB | 10,225 |

What the rows mean, and what to know before touching them:

- **`core without persist`** measures `pod`, `satellite`, `liftoff`, `launchPods`, `restorePods` and
  `origin`: what an app that never imports `persist` ships, and the row that must not grow back by
  accident. Its `path` is spelled `./dist/index.js` on purpose: the site finds the core's limit as
  the entry whose `path` is exactly `dist/index.js` and the `core + devtools` limit as the first
  entry whose `path` is a list (`SizeLimits.vue`, `EntryPoints.vue`, the home page's `eraData.ts`),
  and this row must be neither; `EntryPoints.vue` finds it by that spelling, and draws it as the
  core inside every entry.
- **`devtools alone`** includes the engine modules the bridge reads (`satellite`, `tracking`), which
  a real app already has from the core. **`core + devtools`** is the honest number for an app that
  enables the bridge.
- **The `react` row is three bytes under its limit** (seven before 2026-12-10, see "Adapters")**.** The next change of any size to `src/react/`
  goes over, and esbuild's choice of short names alone moves a row by two or three bytes when a name
  is added to `INTERNAL_PROPERTY_NAMES` anywhere in the build. Code in `src/collections/` moves the
  other rows for the same reason: the short names are handed out by how often each is used in the
  whole build (see "`<Satellite.Each>` over a `Map` or a `Set`").
- **A feature that most apps do not use is kept out of every row but its own** by giving it an import
  of its own: persistence behind `persist()` (2026-11-30: about 1.0 kB out of every entry that does
  not export it), ref pods behind `refPod()` and `useRefPod()`, the pods of a `Map` and a `Set`
  behind `enableMapsAndSets()` in `rocket-state/collections` (an app without the switch pays 89
  bytes: 17 for the switch's hooks and 72 for the errors that say `call enableMapsAndSets()`), and
  `broadcast()` in `rocket-state/devtools`. Each has a test in `tests/dist/` that bundles an app
  without it and finds none of its code.
- **The limits were raised twelve times between 2026-11-26 and 2026-12-05**, each time for a named
  set of fixes or a feature, measured before and after: computed pods with fields and computed
  lists; stored forms and the pairs `satellite()`, `.onChange()` and `liftoff()` return; the fixes
  of six rounds of outside audits (ordered storage writes, resets that are one write per root,
  stores that a render React does not commit cannot change, hydration from a record of the state,
  the reducer's structural diff); copies that stay the engine's own across launches; `refPod()`;
  the Map and Set errors; `broadcast()`. One went down on the way: the reducer entry lost 610 bytes
  when a dispatch became one write, and every entry lost about 1.0 kB when persistence left
  `pod()`'s reach. On 2026-12-11 the two rows of the bridge went up by 0.7 kB (`devtools alone`
  3.4 to 4.1 kB, `core + devtools` 7.3 to 8.0 kB) for redaction and for the values JSON writes as
  `{}`, development-only code that no other row carries: see "DevTools instrumentation". The same
  day the adapters' switch went from 3.6 to 3.65 kB, for the payment keys of
  `defaultRedactedKeys` (3,591 to 3,604 bytes): see "The MCP server", "Redaction". A limit
  is raised only by a maintainer's decision, for a measured reason that is written down here.

The published build also shortens the names of the engine's **internal** properties
(`INTERNAL_PROPERTY_NAMES` in `tsup.config.ts`, esbuild `mangleProps`). esbuild does that by name,
everywhere, so a name may be on that list only if it is used nowhere in the public API and is never a
property of something from outside (an option, a prop, a storage adapter, the DevTools extension, a
React element). Give a new internal field a distinctive name (`rowsToRender`, not `rows`) before adding
it. (On 2026-11-29 the internal names that were also public or external were renamed so that they
could be listed, with the TypeScript language service: `PodNode.key` is `keyInParent`, `children`
is `namedChildren`, a satellite's `disconnect` is `disconnectSubscriber`, the stores' `connect`,
`disconnect`, `subscribe` and `render` are `connectStore`, `disconnectStore`, `subscribeStore` and
`renderTracked`, an async pod's `mount` / `unmount` are `mountPod` / `unmountPod`, a request's
`finish` / `promise` are `finishRequest` / `settledPromise`, and the MCP sender's `report` / `stop`
are `reportToServer` / `stopSending`.) Two gates protect this: `pnpm test:dist` fails if a listed
name is also public or external, and
`pnpm test:shortnames` runs the whole suite with the names shortened.

A name whose short name must never change is **pinned** (`PINNED_PROPERTY_NAMES` in `tsup.config.ts`,
2026-11-30), handed to esbuild as `mangleCache` and to `pnpm test:shortnames` as part of its table:
`persistRoot` is `$P` in every build, ESM and CJS, and in every version. `pod()` tells a `persist()`
value from anything else by `typeof option.persistRoot === 'function'`. A short name esbuild chose
could be one every string or list has as a method (it hands out `at`), and `persist: 'cart'` would
then pass for a `persist()` value and the pod would not persist, without a word; two builds that chose
two names would refuse each other's values with the wrong message. esbuild reserves a pinned name:
no other property is given `$P`. `tests/dist/shortNames.mjs` checks that both formats use the pinned
name, that the long name is gone from them, and that no built-in prototype (`String`, `Array`,
`Function`, `Object`, `Number`, `Boolean`) has it.

## Values are immutable snapshots (copy-on-write)
- A pod never changes a value anybody was given. `state$.user.name.set('Ada')` builds a new `user`
  object and a new root object that share every untouched branch with the old ones, or, where those
  are copies the engine made since it last handed a value out, changes them in place (see "A copy
  is the engine's own until a value is handed out"). `.get()` / `.peek()` return the raw value; a
  changed value always has a new reference for whoever held the old one, an unchanged one keeps its
  reference.
- Plain objects and arrays are traversable (their keys become child pods). `Date`, `RegExp`,
  `Promise`, `WeakMap`, `WeakSet` and class instances are atomic leaves: replace them with
  `.set()`. So are a `Map` and a `Set` until the app calls `enableMapsAndSets()` (2026-12-04),
  and an instance of a subclass of either for good; once it is called, a `Map` the language made
  is a pod of its entries and a `Set` a pod of its members (see "The pod of a `Map` or a `Set`").
- **What a value is, is asked of what it does** (`kindOf` in `src/values.ts`, 2026-11-28): a
  `Map`, a `Set` and a `Date` are told by a method that only they can run (`Map.prototype.has`
  called on the value), tried first for the kind `Object.prototype.toString` names, so a value
  that says what it is costs no throw. Neither `instanceof` (a `Map` of another realm is one)
  nor the name alone (`Symbol.toStringTag`: a `Map` may call itself `Warehouse inventory`, or
  `Object`, or `Array`; a plain object may call itself `Map`) is asked. A plain object and a
  list are told by their prototype (`isTraversable`), before any name is looked at. A display name
  that throws (a `Symbol.toStringTag` getter) names nothing: `kindOf` catches it and asks what
  the value does (2026-11-29, found by an outside audit). `.snapshot()`, `persist` and the MCP sender
  (`toWireJson`) all go through it.
- `.snapshot()` is the only operation that deep-clones, and it copies a `Map`, a `Set` and a
  `Date` only when the language made it (2026-11-28): one whose prototype is some realm's
  `Map.prototype`, asked as `isTraversable(Object.getPrototypeOf(value))`. An instance of a
  subclass (`class WarehouseStock extends Map`) is a class instance like any other, and is
  in the copy as it is: it may hold private fields, which nothing outside its class can
  copy, and a copy without them has methods that throw. `persist` and the MCP sender still
  go by what a value does (`kindOf`): JSON has no classes, and a subclass is stored as its
  entries and loaded as a `Map`. `cloneDeep` keeps a map of the copies it
  has made, so an object that is in the value twice is one object in the copy, and a value that
  contains itself is copied as such (2026-11-28; it threw a `RangeError` before).
- A copy of a plain object has the prototype the object had (`copyFields` in `src/values.ts`): a
  dictionary made with `Object.create(null)` stays one. A plain object of another realm (an
  iframe, a `vm` context) is traversable: `isTraversable` asks whether the prototype has a
  prototype, not whether it is this realm's `Object.prototype`. A named property on an array
  object is not state: a copy of the array leaves it out, and finding out whether an array has
  one costs a pass over it. Which write copies such a list is kept as it was before copies outlived
  their launch (see "A named field on a list is copied where it always was").
- **A field named `__proto__` is a field** (2026-11-29). `JSON.parse` makes such fields, and an
  assignment would set a prototype with one, so every place that writes a field by name defines
  it instead (`defineProtoField` in `src/values.ts`: `.snapshot()`, a copy-on-write copy, a write
  into a copy the engine owns). The name is asked for before the call at each of the three
  sites, so a write pays one comparison and no call.
- **An empty slot of a list is no item** (2026-11-29): `push` (`concat`, not a spread) and
  `remove` (`forEach`, which never asks the function about a slot) keep it an empty slot, as an
  item write, a resize and `.snapshot()` already did, and `<Satellite.Each>` renders no row for it.
- **A copy is the engine's own until a value is handed out** (2026-11-30; until then, only until
  its launch closed). A write changes, in place, the copy an earlier write made of that value, in
  the same launch or in a later one, as long as no value has been handed out since: a hundred
  writes to the items of one list, or a thousand `push`es, copy the list once, also when each is
  a launch of its own. Nothing anybody has been given is ever changed. A node whose value is such
  a copy carries the number of the moment it was made (`copiedIn`, against `copyEpoch` in
  `src/tracking.ts`); `applyValue` takes it away again, so a value that came from outside is never
  changed. Every value the engine gives to outside code passes through `handOut()`, which moves
  the number on (every copy made so far is then left alone for good): `.get()`, `.peek()`, the
  previous value given to an updater function or a comparator, the items given to the function of
  `.remove()`, a value reported to DevTools, the items a `<Satellite.Each>` renders; starting a
  record of the state does too (`forgetCopies`). **New code that gives a stored value to user code
  must hand it out the same way** (call `.peek()`, or `handOut()`), never pass `node.currentValue`
  on directly. Since copies outlive their launch this matters across launches: a value passed on
  without it is changed by any later write, in any launch, until something else is handed out.
  `push` adds to the list in place when its node holds such a copy (`listValue.push`, with
  `adoptItemNodes` for a position asked for before the list reached it), and copies it otherwise
  (`concat`). Either way it claims the list before the write (`claimCopy()`) and keeps it as a copy
  of its own once the write is through, if the node still holds it; a value handed out meanwhile
  has moved the number on, so a reaction that was handed the list in that push's own flush leaves
  it a list nobody may change. `tests/launchPods.copies.test.ts` and
  `tests/copies.acrossLaunches.test.ts` check what can be seen, `tests/copies.inPlace.test.ts`
  pins the copies made in place (it fails where every write copies),
  `tests/copies.holders.random.test.ts` checks random holders, and `pnpm test:freeze` runs the
  whole suite with every value handed out frozen (`vitest.freeze.config.mjs`). Measured process by
  process against the tree before (medians of ten pairs of processes):
  a nested `.set()` 2.30 times as fast, 1,000 `push`es one by one 3.92, every index of 1,000 set
  2.98; reads, creation, effects and a `.set()` of a primitive unchanged. The trade:
  a debugger that expands a pod's Proxy shows the node's `currentValue`, which a later write can
  now change after it was looked at (development only; found in review).
- **A named field on a list is copied where it always was** (2026-11-30, found in review). A field
  with a name (`note`, not a position) on a list object is not state: a copy of the list leaves it
  out, and a change made in place keeps it. With copies that outlive their launch, whether a later
  write copied such a list (and dropped the field) would depend on whether anybody read in
  between. So a write that gives a list one (`applyChildValue`: a string key on a list, which also
  takes in a position kept among the names, harmlessly) calls `claimCopy(true)`, which sets
  `LIST_WITH_FIELD` in `unseenCopies`: until the outermost launch closes, `push` copies
  (`concat`), and when it closes, `endLaunch` lets go of every copy (`forgetCopies`), as every
  launch did before; a value handed out first clears it with the rest. Every sequence then gives
  exactly what it gave before copies outlived their launch, in one launch and across launches,
  with and without reads: the review's model run on both trees, named fields on lists included,
  diverged on 20 of 6,000 seeds without the rule and on none of 34,000 with it (30,000 of 150
  steps and 4,000 of 400). It costs 29 bytes of the core and one call per named write on a list,
  and copies made again after a launch that wrote one. `tests/copies.namedField.test.ts`.


## The node tree (`src/node.ts`, `src/proxy.ts`)
- `PodNode` caches `currentValue` per node; child nodes are created lazily on first access and cached
  on the parent, so `state$.a.b === state$.a.b`. Children with a name are in `parent.namedChildren` (a
  `Map`); the nodes of a list's items are in `parent.itemNodes`, an array by position (with holes
  where no pod was asked for), and their `keyInParent` is that position as a number. An array, so that
  removing one item of a thousand moves the nodes after it with one splice (a `Map` took a
  thousand deletes and inserts, a sixth of the script of the "remove row" benchmark) and creating
  a thousand item pods builds no key strings (6% less script on "create rows"). `toItemIndex()` in `src/values.ts` says what a
  position is: `'12'` is, `'01'`, `'1.5'`, `''` and `'length'` are names. A position asked for
  before the list reached it (`list$[0]` of a list not loaded yet) has its node among the names;
  `getChild` looks there too, and `adoptItemNodes` moves such nodes over before any node of the
  list moves, so no position ever has two nodes. The exception to "a number" (found on 2026-11-30
  by instrumenting the four look-ups of `src/react/rowList.ts`): a position asked for while the list
  held `null` has its node among the names, keyed by the position's string (`'3'`), and is adopted
  (its key a number, in `itemNodes`) only when the list first resizes, because `applyValue` adopts
  only when the value it replaces is a list; from `[]` it is adopted at once. A row of
  `<Satellite.Each>` can be made for such a node, so the list looks its rows up by a key that is a
  number or that number's string, which index the same row (`RowList.run`;
  `tests/react.each.positionAskedWhileNull.test.tsx`). `moveNodesWithItems` puts another array in
  `itemNodes` whenever a node moves or leaves, which is how a `<Satellite.Each>` list knows without
  looking at its rows that each of them is still where it was (`itemNodesSeen`).
- **What only a persisted root has is in a map, not in a field of every node** (2026-11-29).
  The `isHydrated` pod of a root given `persist: persist(...)` is in `hydrationFlags`
  (`src/handle.ts`; put there by the option's own `persistRoot` since 2026-11-30, not by
  `pod()`), read through the `PodNode.isHydrated` getter (a getter, because the
  handle of a string, number or boolean is the node itself: `count$.isHydrated` reads it
  there), and what stores the pod after a reset is in `storesAfterReset` (`src/registry.ts`).
  As two fields more on every `PodNode`, they made creating a pod of an object a sixth slower.
- A write runs two passes: **upward** (`applyChildValue`: each ancestor gets a shallow copy with
  the changed key replaced, or has the key replaced in the copy of the engine's own it holds, and
  is notified) and then **downward** (`applyValue`: existing child
  nodes whose value differs by `Object.is` are updated and notified). Siblings are never touched.
  The upward pass builds every copy up to the root before it stores any of them, so a write that
  an ancestor refuses (an atomic value) leaves every node as it was and wakes nobody. (A copy
  the engine already owns is changed before the ancestors are visited; none of them can refuse
  then, because an ancestor that received an atomic value emptied this node when it did.)
- `version` increments on any change at or below a node; `shallowVersion` only when the node's own
  value or a direct entry is replaced (used by `<Satellite.Each>`).
- **Handles:** the object handed to users is a Proxy when the value is an object of any kind (plain
  object, array, `Date`, `Map`, `Set`, class instance, `null`) or `undefined`, and the `PodNode`
  itself for string / number / boolean values — a leaf `.get()` is a direct
  method call with no Proxy trap. A computed pod has a handle of its own kind (next point). A leaf handle is upgraded to a Proxy if the node later receives an
  object, and also when it is asked for while a read answers as of an earlier moment in which
  the node held one (`getHandle` asks `node.peek()` then, after the checks that are always
  made: `entry$.queue` must reach the field of the object `entry$` held, also when it holds
  a string now). In the same way, whether `push` / `remove` is a list method or a field is
  decided by the value of then while such a read is under way (`resolveProperty` asks
  `node.peek()` for those two names only): a field `remove` of an object that has become a
  list or `null` since is still that field. Read-only views (`.readonly()`) are always Proxies and expose no mutation methods at runtime. The `length` of a
  list is always handed out as such a view (2026-11-29, in the trap: `isList && key === 'length'`):
  it follows the list and has nothing to write it with.
- **The handle of a computed pod** (`createComputedHandle` in `src/proxy.ts`) is an object that
  holds nothing but its node (under `POD_NODE`). Its prototype has the four read methods, each a
  direct call on the node, and *that* object's prototype is a Proxy whose `get` trap answers any
  other name with the child pod of that name. So `total$.get()` finds its method first and passes
  no trap (two published micro-benchmarks read computed pods), and only `summary$.total` reaches
  the Proxy. It is not the node itself, as it was until 2026-11-26: the node's own fields
  (`version`, `namedChildren`, `keyInParent`) would hide a field of the same name in the value.
  That prototype, its trap handler and its Proxy are made with the first computed pod
  (`createComputedPodMethods`, 2026-11-29): made at load they were about 1.2 KB of ready memory
  in every app, and many pages have no computed pod. The names of
  the write methods are reserved on every computed pod and give `undefined` (`push` and `remove`
  are no such names: only a list that can be written has them as methods, and in the value of a
  computed pod they are fields like any other): a computed pod has no write methods, as a read-only view has none.
  `enableMapsAndSets()` takes that prototype over (2026-12-04): it gives it a `get` that also
  takes a key and puts a `Proxy` of the switch's behind it (`collections/computedCollections.ts`,
  see "The pod of a `Map` or a `Set`"); without the switch nothing of this changed.
- **A pod that is not to be written exposes nothing to write it with** (decided 2026-11-26).
  Read-only views, reducer pods, the pods of an async pod and computed pods have no write method in
  the types and none at run time (`undefined`, not a function that throws). An assignment to one
  throws `Rocket State: this pod is read-only` (`rejectReadonlyWrite`; a pod that can be written says
  `use .set() to change a pod`). A computed pod in `restorePods({ only })` or `{ except }` is left
  as it is (`ComputedPodNode.hydrate` does nothing): it follows its sources. Do not add a method
  that exists only to throw.
- **A ref pod has every method of a pod but `.get()`** (`refPod()`, `useRefPod()`, `src/refPod.ts`,
  2026-12-04). Reading one never makes it a dependency, so a render, a satellite or a computed pod
  can read it and is never woken by it; `.onChange()` stays, because a listener is asked for. It is a
  `PodNode` like any other, written by the same code (copies, item pods that follow their items,
  `restorePods()`, `persist`, `shouldUpdate`, DevTools as `refPod/` and `useRefPod/`); only its
  handles differ, and so by the rule above `ref$.get` is `undefined` at every depth, never a
  function that throws, and `get` stays a reserved name (a field called `get` has no child pod).
  - **The handles live in code only `refPod()` reaches**, as `persist()` carries its own:
    `resolveRefProperty` is a copy of `resolveProperty` (change the two together) with three
    differences: `get` gives nothing; `readonly` gives the ref pod's read-only view (no `get`, no
    write method); and a position read in a list (`ref$[2]`) records nothing, where a plain pod's
    makes whoever is recording depend on the list's `length`. Its child pods, the `length` of its
    lists included, are ref pods. A ref node's handle is always a Proxy, also for a string, a
    number or a boolean (a plain leaf's handle is the node, whose class has `get`), and it is kept
    in the node's own `handle` / `readonlyHandle`, so the shared methods find their node in one
    trip (`sharedMethodFor`) and `getHandle(node)` gives the ref handle back. No plain pod's trap
    asks whether it is a ref, and no plain path makes a call more: `profile.mjs --calls` printed
    the same counts as before, and an app that never imports either function carries none of the
    file (`tests/dist/refPodStripped.mjs`). Tried and not kept: one shared trap that reads what to
    hide and which handles to make from its handler (`hiddenMethods`, `handleOf`): the same call
    counts, and 24 bytes more in `core without persist`, 17 in async (past its limit), 23 in
    `core + devtools`, where this design costs 1 to 5 bytes of shuffled short names. Measured
    2026-12-04: the core entry 6,004 -> 6,218 bytes and the React entry 11,564 -> 11,762, for which
    those two limits were raised the same day (see "Bundle-size rule of thumb").
  - **A ref pod of a `Map` or a `Set`** (2026-12-04, with `enableMapsAndSets()`): no `get` of either
    form, so no pod per entry; `peek()`; `size`, `has`, the iterators as untracked reads; the writes
    of a `Map` or a `Set`; a read-only view has the reads only (see "The pod of a `Map` or a `Set`").
    `refPod.ts` puts its handler in `collectionHooks.refPodHandler` as the file loads (the read-only
    handler has it as its prototype, so one `get` serves both), and the switch gives that handler a
    trap that asks `resolveRefCollectionMember` first and hands every other pod to
    `resolveRefProperty`, whichever of the two loads first (a setter put in the hook's place takes
    a handler registered after the switch). Neither file imports the other. An app with ref pods
    and no switch pays the registration, about 10 bytes (core entry +11, React entry +9), and no
    comparison per read; a line that runs as the file loads keeps the trap in any bundle that
    imports anything of `refPod.ts`, so only `refPod()` and `useRefPod()` may
    (`tests/dist/refPodStripped.mjs` looks for the trap in an app without them). Tried and not
    kept: a hook asked at the top of `resolveRefProperty` on every read, 41 bytes.
  - **A function is a value**: `refPod(() => {})` holds the function (a ref holds callbacks, and a
    computed pod nobody can read with `.get()` would follow nothing). `.set()` still takes an
    updater, as every pod's does, so a callback is replaced with `onSave$.set(() => onSave)`
    (`onSave$.set(onSave)` compiles and calls `onSave`). That was chosen over a `.set()` that
    stores a function (2026-12-04); the docs say so where they show a callback.
  - **The types refuse a ref pod wherever a tracked read follows**: `RefPod<T>` has no `get`, so it
    is no `Pod<T>`, `ReadonlyPod<T>`, `PodSource<T>` or `ListPod`, and `usePodValue()`,
    `<Satellite>`, `<Satellite.Each>` and `liftoff()` do not take it. Forced past the types,
    `usePodValue()` and `<Satellite>` read its node directly and subscribe as for any pod,
    `liftoff()` throws a `TypeError` (`source.get is not a function`), and `<Satellite.Each>` hands
    its rows ref pods for the item nodes the ref pod made and plain pods for the ones it made
    itself. `restorePods()` takes one (`RestorableRefPod`, which has `onChange` where
    `RestorablePod` has `get`). `useRefPod()` is owned by its component as `usePod()`'s pod is
    (`restorable: false`, made once, reports only while on screen).
  - `tests/refPod.test.ts`, `tests/react.refPod.test.tsx`, and `tests/refPod.random.test.ts`, which
    makes the same random writes to a plain pod and a ref pod and holds their item pods side by
    side.
- **The pod of a `Map` or a `Set`, once the app calls `enableMapsAndSets()`** (`src/collections/`,
  2026-12-04: it matches Legend-State v3's syntax, and is switched on by the app, so that an app
  that holds no `Map` in a pod ships none of it; where it differs from Legend on purpose is
  settled). **The switch has an import path of its own** (decided 2026-12-04: the core entry's
  size row stays what the core is): `import { enableMapsAndSets } from
  'rocket-state/collections'`, or from `'rocket-state/collections/react'` in a React app that
  shows a `Map` or a `Set` in `<Satellite.Each>` (that entry calls the first and will register the
  rows; see "Subpath Architecture"). `rocket-state` does not export it; it exports the types. The
  modules are `src/collections/index.ts` (the switch, which was `src/collections.ts`) and,
  beside it under their old names, `collectionTrap.ts`, `collectionMembers.ts`,
  `collectionWrites.ts`, `collectionNodes.ts` and `collectionValues.ts`; since step C also
  `computedCollections.ts`, `collectionRefTrap.ts`, `collectionPersist.ts` and
  `collectionPaths.ts` (see "Computed, ref, reducer and async pods, the record, paths and storage"
  below). It was built in steps: the core and the types (A); `<Satellite.Each>` over a `Map` or
  a `Set` (B, 2026-12-04, see "`<Satellite.Each>` over a `Map` or a `Set`" under React bindings,
  with `collectionKeys.ts` and `src/collections/react/`); and computed, ref, reducer and async
  pods, the record of the state and DevTools paths for an entry (C, 2026-12-04, the same day).
  - **What is written.** `map$.get()` is the `Map`, `map$.get(key)` the pod of an entry (the same
    pod every time, to any depth: `store$.users.get('u1').name.set('Ada')`; one of a key that is
    not there reads `undefined`, and writing it adds the key), `size` a tracked number, `has(key)`
    tracked, `keys()`, `values()`, `entries()`, `forEach()` and the iterator tracked reads of the
    whole value (plain values), `set(key, value, origin?)` (returns the pod), `delete(key, origin?)`
    (a boolean), `clear(origin?)`, and `set(map | updater, origin?)` as on any pod. A `Set` has the
    same without a pod per member (`get(item)` is its `get()`, as in Legend), and `add(item,
    origin?)`. Keys are told as a `Map` tells them (`1` is not `'1'`, objects, `NaN`), and
    `map$.someName` is nothing: the keys `'size'` and `'get'` are entries like any other. A
    read-only view (and the pods a reducer pod and an async pod hand out, which are such views)
    has the reads and read-only entry pods, and no `set`, `add`, `delete` or `clear` at all.
  - **How the switch reaches the engine: three places, none of which an app without it pays
    for.** (1) Both handlers of `proxy.ts` are exported, and the switch gives both a `get` trap of
    its own (`resolveCollectionProperty`): a pod that holds a collection is answered from the
    member table of `collectionTrap.ts`, and every other pod as `resolveProperty` answers it,
    whose body is copied in line there (change the three traps together). (2) The upward pass is
    called through a binding (`writeChildUpward` in `node.ts`, set by `setChildWriter`), which
    the switch points at `writeChildOrEntry`: a node that holds a collection takes the entry there
    (copied first, or in place in a copy of the engine's own, `copiedIn`, by the rule of copies),
    any other is `applyChildValue` as before. (3) `collectionHooks` in `values.ts`: `readEntry`,
    asked by `readChildValue` on its side for a parent that is no plain object or list (so the
    downward pass of a whole new `Map` reaches the pods of the entries, by key), and `resetEntry`,
    asked by `reset()` on its side for a parent that is no plain object or list. Without the
    switch a write and a read run what they ran: `profile.mjs --calls` printed the same counts for
    all nine benchmarks (01 to 09), and a micro benchmark of reads through traps, leaf reads and
    writes and item writes measured nothing.
  - **Where the nodes are** (`collectionNodes.ts`). The node of an entry is in the collection's
    `namedChildren` under the entry's own key (its `keyInParent` is that key, of any type: the
    field's declared type says `string | number`, and an entry's is cast), so `getChild` and the
    plain trap never see it. **A key that is neither a string nor a number** (a symbol, an object,
    a `BigInt`, `true`, `null`, `undefined`) is not the name its node is kept under (2026-12-04):
    the node is kept under a stand-in of the module's own (`{}`, one per key asked about, in a
    `WeakMap` by collection node, `entryStandIns`), and its `keyInParent` is still the key. A pod
    that held such an entry and later held a list that resized threw in `toItemIndex`
    (`adoptItemNodes` makes a number of every name: `Number(symbol)` throws), asked an object key
    for its `valueOf`, and took `10n` for the position 10 (its node then took the place of that
    position's own). Every fix in `toItemIndex` cost every list bytes. Kept out of `namedChildren`
    altogether, the nodes would be missed by everything that walks it: the
    downward pass of a whole new `Map` (`applyValue`), `findPodsResetWhileLoading`, a synced
    pod's `collectPods`, `isFollowed` of a computed list's copy, and a row list's
    `disconnectStore`. So they stay, under a name nothing reads as a position; a look-up by key
    goes through `findEntryNode` (`getEntry`, `writeEntry`) or `getChildNode`. What is left: a
    key whose conversion to a property name throws (an object without a prototype) still throws
    when the pod comes to hold a list, in the downward pass (`readChildValue`'s
    `parentValue[key]`, in the core), and an object key's `toString` is called there; a number
    key's node is still adopted as that position's when the list resizes (as a string key's
    node is, which is the rule for a position asked for while the pod held no list), and takes
    the place of a pod made for that position in between. `tests/collections.otherKeys.test.ts`.
    The node of `size` is there under `SIZE_KEY`, and the node that
    answers `has(key)`, whose value is whether the key is there, under a `KeyPresence` per key
    asked about (a reader of `has(key)` runs only when the key arrives or leaves, not when its
    value changes: Legend never tracks `has`, and the prototype woke it at every change of the
    entry). An entry write refreshes the size and that key's presence node
    (`refreshSizeAndPresence`); a whole new value refreshes them in the downward pass. A pod that
    holds `null` and was asked for an entry, or written one, is noted as a `Map` to come
    (`mapNodes`): an entry written into it makes the `Map`. No field was added to `PodNode`.
    Since 2026-12-04 a member of a `Set` has a node too, kept the same way under the member
    itself, which reads the member while the `Set` has it and `undefined` after (`readEntry`);
    only the rows of `<Satellite.Each>` make one (`getChildNode`, which, unlike `getEntry`, does
    not note the pod as a `Map` to come), as a read-only pod. `set$.get(item)` is still the whole
    `Set`. (An entry pod of a key `'a'` held from when the pod held a `Map` reads `'a'` once the
    pod holds a `Set` with that member: `tests/collections.plainPods.test.ts` was changed so.)
  - **Which `get` and `set` are meant.** The members of a collection hand on up to three
    arguments and their count (`arguments.length`): `get()` is the whole value and `get(undefined)`
    the entry of the key `undefined`. `set(key, value)` writes an entry when it is given a second
    argument that is no `origin(...)`; `set(value, undefined)` is the whole value when the first is
    a collection, a function or nothing (generic code passes an origin it may not have), and on a
    pod that holds `null`. A `Set`'s `set(item, value)` throws `Rocket State: a Set has no entries:
    use add(item) and delete(item)`.
  - **Who is woken.** A reader of an entry for that entry only; `size` and `has(key)` only when they
    change; the whole value and the iterators at any change; a write of a value equal by
    `Object.is`, an `add` of a member that is there and a `delete` of one that is not wake nobody; a
    whole new `Map` wakes the readers of the whole value and only the entries whose value differs.
    The comparator (`shouldUpdate`) applies to `set(map | updater)` only, not to an entry, `add`,
    `delete` or `clear` (as it applies to a pod and not to its children).
  - **Forgetting the switch says so.** Before the call, `map$.set(key, value)` took the value for an
    origin and the key for the whole value, and `map$.get(key)` handed out the whole `Map` as the
    entry's pod, whose `.set(value)` (`Map.prototype.set`) then changed the pod's `Map` without a
    word. Both throw `Rocket State: call enableMapsAndSets() to use a Map or a Set as a pod` now
    (`rejectWithoutCollections` in `node.ts`), called by `PodNode.get` only when an argument is
    given and by `PodNode.set` only when a second one is (an `origin(...)` is let through inside):
    a read or a write without one pays a comparison with `undefined` and no call (no time measured:
    leaf `get()` 6.7 ns and a read through three traps 118 ns, before and after), a write with an
    origin pays one call, and a pod of anything but a `Map` or a `Set` ignores such an argument, as
    it always did (`tests/origin.test.ts`). `has`, `add`, `delete`, `clear` and the
    iterators are no functions without the switch, and `size` is a child pod that reads `undefined`.
  - **What stays one value.** An instance of a subclass of `Map` or `Set` (it may hold private
    fields, which nothing outside its class can copy): its `get()` and `set(value)` work, and the
    syntax of a `Map` throws `Rocket State: an instance of a subclass of Map or Set is one value:
    ...`; a `WeakMap` and a `WeakSet`; a `Map` together with another kind of value in the types
    (`Map | 'loading'`). (A `Map` in a ref pod was one value until step C: see below.) A `Map` and a `Set` of another realm are pods of
    their entries, copied into this realm's. `collectionKind` reads `constructor` first (a plain
    object or a list), then the prototype, and asks `kindOf` only of a value of another realm: it
    never reads the name of a class instance, which may be a getter that throws.
  - **Computed, ref, reducer and async pods, the record, paths and storage** (step C,
    2026-12-04). Each reaches the engine through a hook the switch sets or a prototype it takes
    over, never an import: `tests/dist/collectionsReach.mjs` bundles an app with all of them and
    no switch and finds none of `src/collections/`.
    - **A computed pod of a `Map` or a `Set`** (`computedCollections.ts`). `active$.get(key)` is
      a computed pod of the entry, kept in the computed node's `namedChildren` under the key
      itself, whose compute reads the parent and picks the entry out (`readChildValue`, which
      asks `readEntry`): lazy, glitch-free, woken by no equal value, listening only while
      subscribed, as the pod of a field is (one of a string key is the very pod of the field of
      that name), the same pod every time, to any depth. `size` and `has(key)` are such pods too,
      under `SIZE_KEY` and a `KeyPresence` as on a plain pod, so their readers run only when they
      change (finer than tracked reads of the whole value would be; it costs a plain pod
      nothing). The iterators are tracked reads of the whole value. No `set`, `add`,
      `delete` or `clear`, in the types or at run time, and `active$.someName` is nothing. Of a
      computed pod that holds nothing yet (`Map | null`), `get(key)` is an entry pod; of a `Set`,
      `get(item)` is `get()`; any other ignores the argument, as before. `get(key)` works the
      computed pod out once (`peek()`) to know it holds a `Map`; the trap asks the value held when
      it is up to date (`isStale`) and `peek()` otherwise, so with the switch on `summary$.total`
      works `summary$` out where it is stale (always, for one nobody listens to), and an error of
      the compute function goes to whoever reads, at the read. How it gets there: the switch takes
      the prototype every computed handle shares (`createComputedHandle(undefined)` makes it),
      gives it a `get` of its own (`readComputedOrEntry`: no argument is `node.get()`) and puts a
      `Proxy` of its own behind it (`Object.setPrototypeOf`), whose trap is `computedChildHandler`
      of `proxy.ts` plus the members of a collection (change the two together). `computed.ts` and
      `proxy.ts` did not change: without the switch `total$.get()` finds its method first and
      passes no trap. The micro benchmarks of computed pods (diamond, chain of ten; two trees, one
      with this work, interleaved, means of eight runs each) read 225.9 and 227.1 ns, then 235.1
      and 242.8 for the diamond and 649.9 and 632.1 for the chain, on a machine that was not quiet:
      noise. The prototype is made when the switch is called (ready memory for an app with the
      switch and no computed pod).
    - **A ref pod** of a `Map` or a `Set`: see "A ref pod of a `Map` or a `Set`" above. Its reads
      are `refHas`, `refKeys`, ... of `collectionMembers.ts` (`peek()`, or for `has` and `size`
      the value without handing it out); its writes are the members of a plain pod.
    - **Reducer pods and async pods** read entries through the read-only trap, which is all they
      needed. `tests/collections.reducerAsync.test.ts` holds it: entry pods are read-only, and a
      dispatch that returns a `Map` with one record changed and the others as they were wakes that
      entry's readers only. The structural diff does not match a `Map`'s entries with the
      state's (`store(undefined, item)` in `copyCollection`, `src/reducer/structuralDiff.ts`): a
      record the reducer copied inside a `Map`, equal or not, is stored as a copy and its readers
      are told (a reader of one of its fields only when that field changed). Left as it was, and
      pinned by a test: the reducer is not the switch's code.
    - **The record of the state** (`earlierState`). Whether a pod is the pod of a `Map` is asked
      of the value of then (the first line of `resolveCollectionProperty`, and `valueReadAbout` in
      `collectionMembers.ts` for `get(key)`, the subclass check and a ref pod's members), as
      whether `push` is a list's method is; `get(key)`, `has`, `size` and the iterators read
      through nodes whose `readValueThen` finds the entry in the `Map` of then (`readEntry`). The
      node of an entry is the node of its key, so the entry of then is the one reached. A
      computed pod's kind as of then is `peek()`'s. With the switch on, a trap read pays one
      comparison with `undefined` more, and no longer stores `listValue`.
    - **Paths** (`collectionPaths.ts`, `entryStep` in `mcp/wire.ts`). The bridge names a pod as
      code reads it: `Users.get("u1").name`, `Scores.get(42)`, `Flags.get(true)`,
      `Rollout.get("eu.west")`, `Users.size`, `Users.has("u1")`, `Tags.has("red")`, the key in
      JSON's spelling. A key that is no string, finite number or boolean (an object, a symbol,
      `undefined`, a `bigint`, `NaN`, `Infinity`, and `null`) stops the path at the collection,
      which is then named whole: what came after is dropped, and nothing false is said. `null` is
      among them because the wire cannot tell it from `undefined` (a `Map` goes as a list of
      pairs, and JSON writes `undefined` in a list as `null`), so the server could not read
      `get(null)` back. A pod below a `Set` that is no
      `size` or `has` (the pod of a member, or of a field from before the `Set`) stops the path
      too. How: `pathStep(key, parentValue, pathAfter)` writes a step in front of the path that
      follows it (it took `isInList` before), and the bridge's loop calls
      `(collectionHooks.entryPathStep ?? pathStep)(...)`, whose switch version returns `''` to drop
      what came after: `devtools alone` +11 bytes, `core + devtools` -6 (short names moved).
      Tried and not kept: `collectionHooks.entryPathStep?.(...) ?? pathStep(...)` with the `''`
      test in the bridge, 36 bytes of `core + devtools`, 21 past its limit. On the server,
      `splitPath` (moved with `readPath` to `src/mcp/paths.ts`) reads `.get(<JSON>)` and
      `.has(<JSON>)` as `{ member, key }` steps, which `readPath` takes, with `.size`, in a `Map`
      or `Set` tag; `findChanges` compares two `Map` tags entry by entry when text names every key
      (`Users.get("u1").name`), and a `Map` with a key it does not name, or a `Set`, is one
      change. `get_state` reads back every trigger the bridge names
      (`tests/collections.paths.test.ts`, through the bridge and the server together).
    - **Storage** (`collectionPersist.ts`). `withValueFrom` of `persist.ts` is byte for byte what
      it was before Map pods but for one hook, asked first: `collectionHooks.withEntriesFrom`, a
      walk of the switch's own that is that walk and `withValueAt` in one and also steps into a
      `Map`'s entries by key (change the two together). So a pod of an entry reset while the
      stored value loaded keeps what it holds for its key inside the stored `Map` (the other
      entries load), a key the pod was created without is taken out of it, and a pod
      `restorePods({ except })` left out takes what was stored for its key (the reset kept the
      `Map` whole, the place it could keep, so its other entries stay as they were); where the
      reset value has no `Map` there and one was stored, a `Map` is made. It cost the core row
      about 12 bytes, against the 54 of the branch that took a `Map` as one place, which every
      app that persists carried. `tests/collections.persistParity.test.ts` runs the 271 tests of
      persistence and of `restorePods()` with the switch on.
  - **Types** (`src/types.ts`). `MapPodMembers`, `ReadonlyMapPodMembers`, `MapPodReads`,
    `NullableMapPodMembers`, `ReadonlyNullableMapPodMembers`, `SetPodMembers`,
    `ReadonlySetPodMembers`, `CollectionPodMembers`, `ReadonlyCollectionPodMembers` and `Collection`
    are new. `AtomicObject` no longer has `ReadonlyMap` and `ReadonlySet`, and its `WeakMap` and
    `WeakSet` say `{ readonly size?: never }` (a `Map` whose keys are objects has the shape of a
    `WeakMap`). `PodChildren` and `ReadonlyPodChildren` give the members after the leaf check (asked
    first, it made `pod(any)` a `Map` pod), to a `T` all of whose kinds are a leaf, a `Map` or a
    `Set`. A `Map` that may be `null` has `get(key)` and `set(key, value)` only, so `product$.size` of
    `{ size: number } | null` is still a field. The types offer the members whether or not the
    switch was called. `ComputedPod<T>` is `ReadonlyPod<T>` and offers them too, which a computed
    pod has at run time since step C. Step C (2026-12-04) added `RefMapPodReads`,
    `RefMapPodMembers`, `RefNullableMapPodMembers`, `ReadonlyRefSetPodMembers`, `RefSetPodMembers`,
    `RefCollectionPodMembers` and `ReadonlyRefCollectionPodMembers` (exported from `rocket-state`),
    and changed `RefPodChildren` and `ReadonlyRefPodChildren`, which kept a `Map` and a `Set` one
    value: after the same leaf check, they give a ref pod of a `Map` or a `Set` those members (no
    `get`; a `Map | null` ref pod has `set(key, value)` only, and its read-only view nothing).
  - **Measured** (2026-12-04, gzip). An app without the switch: `core without persist` 4,849 ->
    4,938 bytes (17 for the three places above; 72 for the two guards of the point before, of
    which the message is about 33 and the guard of `get(key)` 3); every row that does not import
    the switch grows about as much (React 11,762 -> 11,864, reducer 4,791 -> 4,882, async 5,531 ->
    5,622, `core + devtools` 7,143 -> 7,235, `devtools alone` 3,265 -> 3,264), and five of them are
    over their limits by that. The whole core entry, which exported the switch, 6,218 -> 7,747; an
    app that calls it adds 1,430 bytes. With the switch in an entry of its own (the same day) the
    core entry is 6,365 bytes, `rocket-state/collections` (the core and the switch) 5,298 and
    `rocket-state/collections/react` 5,312. With the switch on, a read through traps of a plain pod is
    2 to 4% slower than without it, and an item write 2 to 3% (micro benchmarks, medians of five);
    1,000 `set(key, value)` with no read between take 0.1 ms (one copy of the `Map`), with a
    `get()` after each 11.9 ms (a copy each), and 1,000 writes of a field of 1,000 entries, each
    with a reader, as many as the same writes to a list (1.0 against 1.1 ms).
  - **Tried and not kept.** The switch's trap calling `resolveProperty.call(this, node, key)` for
    every other pod: reads through traps 13% slower than without the switch, against 6% in line
    (2 to 4% once `collectionKind` read `constructor` first). A guard of `set(key, value)` for
    every pod: it broke "ignores a last argument that is not an origin". The guard asking `kindOf`
    (another realm's `Map` too): 11 bytes more; asking `instanceof Origin` at the call site: 12. `collectionKind`
    reading `Object.prototype.toString` before `instanceof Object`: it read a class instance's
    `Symbol.toStringTag` getter, and threw with it (`tests/reducer.audit.test.ts`, with the switch
    on).
  - **Known edges.** A pod that held a `Map` with a symbol key whose entry pod was asked for, and
    holds a list later that grows or shrinks, throws from `toItemIndex` (`adoptItemNodes` reads the
    name of every child). Looked at on 2026-12-04 and left: every rewrite of `toItemIndex` that
    turns the key to text first (`String()` writes a symbol, `Number()` refuses one) cost 2 to 5
    bytes of every row, `core without persist` included; a fix on the switch's side would keep the
    nodes of keys that are no string or number out of `namedChildren`, in `collectionNodes.ts`.
    (An object key with a `toString` that throws throws there too, and in `readChildValue`.) A
    stale leaf handle (`count$`, given while the pod held a number: the node itself, which no trap
    stands in front of) of a pod that holds a `Map` now answers `get(key)` with the error above,
    switch or no switch; telling the two apart is a test of the switch in `rejectWithoutCollections`,
    bytes of `core without persist`, which may not grow: left. A `Map` of another realm passes the
    guards (`instanceof`): left (asking `kindOf` is 11 bytes, see "Tried and not kept").
  - `tests/collections.*.test.ts` (`off` runs with the switch off: Vitest gives every test file a
    module registry of its own, which is what keeps the switch per file; `entries` turns it on
    through `src/collections/react` and holds that `rocket-state` does not export it; `computed`,
    `refPod`, `reducerAsync`, `stateRecord`, `paths` and `persist` hold step C, and
    `persistParity` runs the tests of persistence and of `restorePods()` once more with the switch
    on, 271 of them, by importing their files),
    `tests/collections.random.test.ts`, `tests/dist/collectionsStripped.mjs`,
    `tests/dist/collectionsReach.mjs` (an app with ref pods, computed pods, persistence and
    DevTools and no switch carries none of `src/collections/`; with it, those work from the built
    ESM and CJS files), and
    `tests/dist/crossEntry.*` (the built switch of either entry reaches the pods of the built core,
    in ESM, in CJS, and in one Node program that imports one and requires the other). The whole suite was run
    once with the switch on for every file (a setup file that calls it): the six tests that say a
    `Map` or a `Set` is atomic failed, as they must, and nothing else.
- **Atomic values:** `Date`, class instances, and a `Map` and a `Set` before `enableMapsAndSets()`
  have no usable child pods (a child reads `undefined`); writing a key inside one throws
  `Rocket State: atomic values have no child pods`.
- **A key the value does not have reads `undefined`**, also one the prototype has (`constructor`,
  `toString`, a list's `map`, `__proto__`): `readChildValue` in `src/values.ts` asks whether the
  key is the value's own, but only when what it read is a function or the key is `__proto__`, so
  an ordinary read pays one `typeof`. `tests/missingKeys.test.ts`.
- **Methods are shared, not bound:** every Proxy pod answers `get`, `set`, ... with one shared
  function per method name that finds its node from `this` (zero allocations per pod). Methods must
  therefore be called on the pod; a detached `const { get } = state$` throws.
- **A method call on a Proxy pod is one trip through the trap, not two.** The trap leaves the node
  it handed a method out for in `methodNode` (`src/proxy.ts`), and the shared function takes it
  from there when its `this` is that node's handle or read-only view; called on another pod, or
  kept and called later, it asks its pod as before (`getPodNode`). The function lets go of the node
  when it is called, so at most one node is held on to this way, and only until the next method is
  asked for (a method asked for and never called, and `push`, which always asks its pod). Both
  handlers share one `get` trap, which reads `isReadonlyView` from its handler (the engine calls a
  trap with the handler as `this`); method names are looked up in `METHOD_KINDS`, an object
  without a prototype; every method but `push` hands on exactly two arguments.
- **A list replaced by something that is no list has lost every item** (2026-11-28): `applyValue`
  treats `null` / `undefined` as `[]` for the item nodes, which are detached. A pod kept from
  before can then never write into the list that comes next (an old row, a late save, another
  account's rows). A position asked for while there is no list is among the names, as before.
- **Writing the `length` of a list writes the list**, cut off or made longer (`replaceValue`),
  so the pods of the rows that are cut off are detached. Only `restorePods({ only: [list$.length] })`
  gets there: the pod is read-only in the types and at run time. It is written only into a list
  that is there now, from a list that was there at the start (2026-11-29): a list that is `null`
  now has nothing to resize, and one that was `null` at the start had no length to go back to.
  Nothing is written then, and nothing throws half way through a reset.
- **`.reset()` leaves a mark** (`node.resetBy`: the origin active at that moment, or `true`). A
  reset to the value a pod already holds changes nothing a listener could hear, and two things
  must know of it all the same: a persisted pod that is still loading (also when the mark is on
  one of its child pods: `findPodsResetWhileLoading` in `src/persist.ts` keeps what those hold
  when the stored value comes in), and an async pod. A
  child pod that is reset to a key its parent was created without has the key taken away, not
  left behind holding `undefined`. A pod whose parent holds no object or list now (`null`, a list
  not loaded yet, a `Date`) writes nothing when it is reset, and still leaves the mark
  (2026-11-29): a place built for it would be half an object, or an object where a list belongs.
  Once the reset is in place, `reset()` calls what `storesAfterReset` holds for its root
  (`announceReset`, a walk up), whether or not anything changed, and so does
  `restorePods({ except })` for a root
  it writes around kept parts. Only a persisted root that has loaded has one (see Persistence). It writes
  nothing itself: it puts a write in line for when the launch the reset was made in closes.
- **List item pods follow their items when a list resizes:** when an array pod receives an array of a
  different length (`remove`, an insertion, a filter), each child node holding an object follows that
  object to its new index (same handle, new `keyInParent`). Surviving rows keep their pod and are not
  notified. The node of a removed item whose slot is taken over is detached (`parent = undefined`,
  value `undefined`). Same-length replacements (swap, sort, a new page) keep nodes positional, so
  the changed positions update in place. Primitive items are always positional.
- **Only a root holds the value it was created with** (`initialValue`; a child's is found
  through its root, `readInitialValue` in `src/registry.ts`). A child pod that kept its own first value kept a
  document that had been closed since alive for as long as the pod lived.
- **Subscribers:** a node stores a lone subscriber directly and allocates a `Set` only for a second one.
  A node tells its subscribers which node changed: `onDependencyChanged(source)`. Satellites and
  computed pods ignore the argument; a `<Satellite.Each>` list uses it to know which item changed.
- Every write method takes an optional `origin(...)` as its last argument and hands it to
  `replaceValue(nextValue, writeOrigin)`; `push` finds it after its items.
- Reserved property names (they are pod methods, not child keys): `get`, `peek`, `set`, `onChange`,
  `snapshot`, `restore`, `reset`, `hydrate`, `readonly` (`get` also on a ref pod, which has no such
  method: the name gives `undefined`); plus `push` / `remove` on arrays,
  `isHydrated` on persisted roots and `dispatch` on reducer pods; and, on the pod of a `Map` or a
  `Set` once `enableMapsAndSets()` was called, `has`, `keys`, `values`, `entries`, `forEach`,
  `size`, `delete`, `clear` and (a `Set`'s) `add`, where no other name is anything (a `Map`'s
  entries are reached with `get(key)` only). On any other pod those names are fields, switch or
  no switch. The types agree for all of
  them (2026-11-29). A value with a field called `isHydrated` (a state with a field called
  `dispatch`) takes a **first overload** of `pod()` / `usePod()` with `persist` (of `reducerPod()`
  / `useReducerPod()`), chosen by `WhenFieldNamed` on a parameter, and gets `StrictPersistedPod<T>`
  / `StrictReducerPod<State, Action>`, in which the field has no child pod. Every other value,
  `any` and a generic `T` fail that overload (a conditional type left unworked for a generic `T`
  makes the overload fail, and the call takes the next) and keep `PersistedPod<T>` / `ReducerPod`,
  intersections with `Pod<T>` / `ReadonlyPod<State>` that generic code can hand on
  (`createStored<T>(...): Pod<T>`). Tried and taken out first: a second instantiation of the
  children without the name for every persisted pod (generic code could no longer hand one on),
  a constraint that rejects, and a weak-type constraint (`T extends { isHydrated?: unknown }` lets
  `{}`, `any` and a generic `T extends object` through on TypeScript 6 and 7). The last overload
  of `pod()` and `usePod()` is the ordinary one, written a second time (2026-11-30): when no overload
  fits a call, TypeScript names what the last one wanted, so `persist: 'cart'` reads `Type 'string'
  is not assignable to type 'PersistOption'`, and `{ key: 'cart' }` held in a variable names the
  brand, `made by persist(): pod(value, { persist: persist('key') })`. Until then the last was the
  explicit-type compute overload, and every misuse of the options read `not assignable to
  () => unknown`. No call that compiles changes (each fitted the same overload earlier); what does
  change is `ReturnType<typeof pod>` / `Parameters<typeof pod>` (and `usePod`'s), which are the
  ordinary overload's now: they were the compute overload's, whatever this document said before. A tuple that may be `null` keeps its positions' types (`TuplePodChildren` on both
  branches of `PodChildren`), and a compute function given value options (`persist`,
  `restorable`) is typed as the computed pod it is, through a deprecated overload that `any` does
  not take (`UnlessAny`).
- **Persistence is reached through `persist()` only** (decided 2026-11-30: persistence leaves
  `pod()`'s reach, so an app that never persists does not ship it; for this option only, this
  reverses the decision of 2026-11-25 to keep the API over the size rows). The option takes what
  `persist('cart')` or `persist({ key, storage })` returns (`PersistSettings` is the public type of
  that object, `PersistOption` the type of the result, told apart from a key or an object by a
  field that exists in the types only, as `Origin` is told by `isOrigin`): an object of the
  library's own with one method, `persistRoot` (`$P` in the build: see "Bundle-size rule of
  thumb"), which `pod()` calls and which sets up the `isHydrated` pod and attaches the root.
  `pod()` names nothing of persistence. Before, it imported the persistence code, and every app
  that created a pod shipped it (about 1.15 kB gzip): no bundler can tell that an option is never
  given. "Core, minimal usage" went from 5.64 to 4.50 KB gzip, and the benchmark app from 79,100
  to 77,897 bytes gzip.
  - A value `persist()` did not make (a key, `{ key }`, `''`, `0`, `false`) throws
    `Rocket State: persist takes persist('key')` in `pod()`, before storage is touched. `null` and
    `undefined` mean "not persisted" (`!= null`: options built from optional values pass `null`);
    until 2026-11-30, `null` made a persisted pod without storage, whose `isHydrated` was the flag.
    A computed pod ignores `persist`, whatever it is given, as before.
  - The result describes where the value is kept, and is read when each pod is created, not when
    `persist()` is called: given to two pods, it keeps both under one key, as the same key given
    twice did. A persisted pod holds it through its options: 128 bytes more per persisted pod than
    the plain option held (the object, its method's closure and that closure's context; measured
    with 1,000 pods, which have exactly the nodes and handles they had before).
  - **It carries the code of the copy that made it.** `persistRoot` refuses a pod of another copy
    of the engine (`!(node instanceof PodNode)`) and throws `Rocket State: persist() and pod() come
    from two copies of rocket-state` before anything is read. The option used to be data, which
    any copy's `pod()` acted on; given across copies now, a pod would load and have no
    `isHydrated`, and no `restorePods()` of its own copy would reach it, without a word. (Two
    copies are unsupported, see "One copy of the engine per program"; a half-working pod is
    worse than an error.)
  - **What stays in every app**, about 550 raw bytes: the `hydrationFlags` map, the `isHydrated`
    getter and the trap's line for that name; `storesAfterReset`, `announceReset` and its calls
    in `reset()` and `restorePods()`; `isHydratingByPosition` and its branch in
    `moveNodesWithItems`; and `pod()`'s check of the option. Each sits in code every pod runs,
    which cannot know whether `persist` was imported (a module-level `let` that only `persist.ts`
    assigned would not help: a bundler keeps the code that reads it).
  - **A build without tree shaking pays as before 2026-11-29**: Metro by default, Node, a dev
    server load `persist.ts` whole, and its functions are created at load, about 2.5 KB of ready
    memory by the measurement of 2026-11-29 (not measured again). The factory that avoided it
    (`createPersistence()`) was taken out: where a bundler shakes, the whole file is left out now.
  - `tests/persist.option.test.ts` and `tests/react.persist.test.tsx` hold all of this (a second
    copy is loaded through a fresh module registry); `tests/dist/persistStripped.mjs` proves that
    an app that never imports `persist` ships none of it, that one that does loads and writes, and
    that the built ESM and CJS files, loaded side by side, refuse each other's `persist()` values.
- **Persistence** (`src/persist.ts`): a stored value that is a plain object is laid over the plain
  object the pod holds at that moment, field by field at the top (`{ ...current, ...stored }`), so
  a field added to the pod in a later release keeps its default for a returning user. Below the
  top, and for a list, a `Map` or any other value, the stored value is taken whole. A stored
  object that cannot be laid over the pod's (a getter of the pod's object throws) is loaded
  unmerged (2026-11-29; the error escaped before, and the pod never loaded). The merge is made
  before the pods reset while loading are collected. The file's functions are module functions
  (they were made by a factory, `createPersistence()`, from 2026-11-29 to 2026-11-30: see the
  point above). The value just
  loaded is not written back; the next change writes everything. Since 2026-11-28:
  **one write is under way at a time**, from the moment `setItem` is called until it returns
  or its promise settles (two writes at once could land in either order); a change made
  meanwhile, also by `setItem` itself (an app that resets an expired account as a save is
  queued), is the next write and never one inside it, and `writeStoredValue` does nothing
  while the pod holds exactly what storage was last given (`writtenValue`, which replaced a
  flag: a write that ends asks whether the pod still holds what it wrote); a pod that was
  **reset while it was loading** does not load what was stored, and stores what it holds (a
  restorable pod with a storage registers with `restorePods()` before `getItem` is called, for a
  storage that answers at once and one that answers later alike, so a bare reset reaches it,
  also one made by `getItem` itself as it starts to read). What a
  reset touched is laid into the value **by place, before the one write** (`withValueFrom`):
  a pod below the root that was reset keeps what it holds inside the stored value (a row is
  the row at its position, also in a stored list of another length; never written after the
  load, where the list's pods have moved on), and a pod that `restorePods({ except })` left
  out takes what was stored for it inside the reset value. **A stored value is loaded by
  position** (`hydrateByPosition` in `src/node.ts`): what comes out of storage is made of new
  objects only, so a list's pods cannot follow their items into it; for that one write a pod
  stays at its position, and only the pods past the end of the stored list are detached. A
  pod a component holds for a row is then the pod of the stored row there, whatever the two
  lengths (it was, already, when they were equal). The rule is back to normal before any
  listener of the load runs. **One walk lays a pod's place from one value into the other**
  (`withValueFrom(target, source, node, isKept)`, 2026-11-28; once `enableMapsAndSets()` was
  called, `collectionHooks.withEntriesFrom` walks in its place, and steps into a `Map`'s entries
  by key: see "The pod of a `Map` or a `Set`"): a pod that was reset where its
  parent held nothing (`session` was `null`, or had no key) holds nothing, so its key is
  taken out of the stored value (it was left in, and the account came back); a pod a reset
  left out has the objects on the way to it made in the reset value where that has none
  (`preferences` created as `null`), and keeps what it holds where nothing was stored on the
  way to it. A list on the way is only walked through at a position both lists have, and a `Map` or a `Set`
  on the way is one place (2026-12-04, `isCollection`): the pod of an entry that was reset while
  loading keeps the whole collection as it is, and one a reset left out takes the whole stored one.
  **When loading is over, storage is given what the pod holds unless that is what was
  loaded** (in one launch with attaching the listener that stores and with `onHydrated()`,
  so a change made inside that first `setItem` wakes the listener, which is there by then), after the listeners of the load and after `reportUncaughtError`: what a reset
  kept, and what a listener of the arriving value (or `reportError()`) wrote, such as a
  sign-out of an expired account, also when a listener threw (the write is no longer in a
  `finally`: the only call that can throw, `hydrateByPosition`, has a `try` of its own); the
  listener that stores is attached after that and **before** `isHydrated` turns `true`, so the
  value just loaded is not written straight back and a write made by whoever waited
  is stored; a listener that throws while a stored value arrives is handed to
  `reportUncaughtError` (`src/reportError.ts`: `reportError()` where there is one, the console
  elsewhere), because nobody called that write, and loading finishes all the same. Everything
  that touches the storage option is inside one `try` (a `storage` getter may throw).
  `isHydrated` is a computed pod over the status node: nothing can write or reset it. A `Map`, `Set`, `Date` and
  `BigInt` are stored under a tag (`{ __type, value }`), told by `Object.prototype.toString`
  (so one of another realm is still one), and so is an object that has a `__type` field of its
  own (tag `Object`, value `[its __type, its other fields]`; asked of what `toJSON()` returned),
  which would otherwise be taken for a tag when it is loaded. A tag is exactly those two keys,
  with a `value` of the kind this package writes under it (text for a `Date` and a `BigInt`, a
  list for the rest) that the reviver accepts: data that merely has a `__type`
  (`{ __type: 'Map', label }`, written by other code) is left as it is. A reviver gives
  `undefined` for what was never written under its tag: a `Date` whose text is not what
  `toJSON()` gives (`"next-billing-period"`), a `BigInt` that does not read back as its
  digits. The `Object` reviver also reads what the build of 2026-11-27 wrote (a list of
  `[name, value]` pairs, `__type` among them): **a stored form, once shipped, is read for good.** What is stored is trusted to have the pod's shape: a check by kind was
  considered on 2026-11-27 and left out, because a pod typed `boolean | 'auto'` stores both kinds.
- **Persistence, the rules of 2026-11-29**. "Storage was given this already"
  is asked with `Object.is` (`NaN` is what a blank number field gives, and `===` wrote it for
  ever). **A write that failed gave storage nothing**: one that rejected, threw, or had no JSON
  text (a root of `undefined` or a symbol, which is not written, like a value that contains
  itself) leaves `writtenValue` as `NO_KEY`, and it is repeated only when the pod changed while
  it was under way (`writeState` 2: one write and a change since; 1: one write; 0: none), so a
  storage that always fails is written once per change.
  **A write runs in a launch** (serialising and `setItem`), so a change made by `toJSON()` or by
  `setItem` is the next write, and the loop guard bounds a storage that changes the pod at every
  save; both kinds of storage end a write through `finishWriting(hasWritten)`, outside the `try`
  that asks for the text and calls `setItem`, so a write is never ended twice (what `setItem`
  returned, or `NO_KEY` when storage was given nothing, goes to `whenSettled`). **`then` is read
  once** (`whenSettled(result, onSettled)`, for the read and the write, called at once and not
  through a new `Promise`, which costs a microtask an outside test suite's IndexedDB cases noticed; a value
  that is no thenable is settled at once, `NO_KEY` as a failure); a `then` that throws
  is a failure of that read or write. **A tag** is a `__type` that is a string naming a reviver,
  with a `value` of the kind written under it, checked by each reviver (a `Map`: a list of
  pairs, so a foreign row of three columns is data), and an object is written under the tag
  `Object` only when its `__type` is not `undefined`. **A read that failed** (or gave what is not
  JSON) leaves storage as it is, for the next read (a migration that was interrupted is tried
  again), and `writtenValue` as `NO_KEY` when nothing was reset while loading; a reset of the
  root or of any pod below it while loading makes the pod store what it holds when loading
  ends, also after a failed read. Once loaded, a persisted root has an entry in
  `storesAfterReset`, which queues one subscriber per pod (`{ run: writeStoredValue }`) inside
  a launch of its own. A reset
  that reaches the root or a pod below it, also one that leaves the value as it was, is stored
  **as a reaction**: when the outermost launch closes (at once for a bare `.reset()`, after
  `restorePods()` or `launchPods` for one made inside them, in the next pass for one made in a
  flush). What is written is what the pod holds then, and only when that is not what storage
  was last given. So a sign-out on a screen that shows the defaults after a failed read is
  stored, a launch that resets and imports writes the import alone (written at the reset, the
  blank value was what storage kept when the import's write failed, found by an outside audit), and no storage
  code runs inside `restorePods()`'s work on a pod (a `setItem` that wrote the pod there had its
  write unregistered with the reset).
- The comparator (`shouldUpdate`) applies to `.set()` on the pod it was given to. Child pods use
  `Object.is`. `restore` / `reset` / `hydrate` bypass the comparator but ignore an identical value.

## Tracking, batching, glitch-freedom (`src/tracking.ts`, `src/satellite.ts`, `src/computed.ts`)
- What records reads is a `ReadRecorder` (`dependencies`, `isSubscribed`); a `ReactiveSubscriber` is
  one that can also be attached to what it read. A list row is only a recorder.
- The active tracking context is one module variable (`activeSubscriber` in `src/tracking.ts`); each
  tracked or untracked region saves the previous one and restores it in `finally`, so contexts nest
  like a stack without an array. (Indexing an empty array at -1 made untracked reads ~20x slower.)
  It is exported for the Proxy trap, which asks `activeSubscriber !== undefined` itself when a
  list's item is read by position (2026-11-29: there is no `isTracking()` any more, a call per
  such read).
- Every write is its own launch: all nodes are updated first, subscribers only queue themselves, and
  queued subscribers run when the outermost launch closes. A satellite reading five updated pods
  runs once. **A satellite's first run is a launch too** (`runFirstTime`): a pod its effect
  writes wakes its readers when the effect has returned, as in every later run. (An effect that
  wrote a pod it read was run a second time inside its own first run, and the cleanup that run
  returned was lost.) A satellite whose cleanup stops it does not run again. `runFirstTime`
  writes that launch out (`beginLaunch` / `endLaunch`, with `launchPods`' rule for an error
  while it closes) instead of handing `launchPods` a closure (2026-11-29): a function made for
  every satellite was a twentieth of creating one and stopping it.
- **An effect that stops its own satellite and returns a cleanup has it called at once**
  (`Satellite.run`): the cleanup is for what that very run set up, and no later run or stop
  would call it. A stopped satellite holds on to no pod: `disconnectSubscriber` gives it the
  shared empty map (`NO_DEPENDENCIES`), and empties its own map only while the satellite is
  mid-run (a satellite that stops itself is still running and records what it reads into it).
  (`Map.clear()` allocates a new table: it was a sixth of creating and stopping a satellite,
  2026-11-29.) A `liftoff` that has fired or was cancelled
  forgets what its last waiting run read (whoever keeps `land` keeps no pod).
- **A satellite never runs inside its own run, and a start that was asked for is made**
  (2026-11-28). A `start()` made by its cleanup or its effect while `run()` is calling them
  (`isMidRun`) is owed (`isStartOwed`): the satellite stays unsubscribed meanwhile, so
  nothing the stopped run still reads subscribes it, and the stopped run's cleanup is called
  at once, as for any run that stopped itself. The run's `finally` then puts the satellite
  in line (`queueSubscriber`), whatever the run did after asking, also when it threw: the
  start is the next pass of the flush, a first run, and the error still reaches whoever
  made the write. (Made after the `try`, a start whose run threw was lost; made by calling
  `connectAgain` from inside `run`, a satellite that restarts itself on every run met the end
  of the stack instead of the loop guard.) `isStartOwed` is also how a first run is told:
  a new satellite is owed one, `run()` takes no argument, and `connectAgain` sets the flag
  and runs a launch of its own. A start whose run fails, and that asked for no other, is
  let go of in that `finally`, so a later `start()` tries again; when the run that asked
  and the restarted run both throw, the first error is thrown, as in the flush. A `stop()`
  after the `start()` takes it back. `runFirstTime` keeps its `catch` for the calls that
  create a satellite (`satellite()`, `liftoff()`, `useSatellite`, the computed-list copier):
  one whose launch fails in any way is never handed back, so it is released; a `start()`
  whose own run succeeded stays started when a reaction it woke throws.
- **The loop guard counts runs, not passes**: a subscriber that has run a hundred times in one
  flush is a loop; a chain of a hundred and fifty listeners, each writing the next pod, is not.
  The subscriber that loops is not run again in that flush, and that is all: every other one
  that waits still runs, and the error is thrown when the flush is over. The counts are a `Map`
  made only for a second pass, which few flushes have (one per flush was an eighth of a write
  that wakes one listener), and they are kept by `hasRunTooOften`, out of line: a flush that
  carries the counting is too large for V8 to inline what it runs (2026-11-29).
- **The flush takes turns with two sets** (`pendingSubscribers` and `spareSubscribers`,
  2026-11-30) instead of copying the waiting subscribers into an array for each pass: the set a
  pass runs is emptied after it, and what a pass wakes waits in the other. One list of errors
  serves every flush (`flushErrors`, emptied before the first error is thrown: a flush never runs
  inside another). So a write that wakes one listener allocates nothing in the flush but the
  emptied set's new table. `holdSubscribers` puts back whichever set it found, so it works inside
  a flush too. `tests/flush.listener.test.ts`.
- **A launch that woke nobody calls no flush** (2026-11-29): `endLaunch` asks
  `pendingSubscribers.size` before the call, and `flushPendingSubscribers` no longer asks it. A
  write with no listener was a tenth slower for the call.
- **A record of the state as it was at one moment** (`StateRecord` and `readAsOf` in
  `src/tracking.ts`, 2026-11-28; `startStateRecord` and `holdStateRecord` in
  `src/stateRecord.ts`). Nothing is copied when one starts. **Everything the engine does with a
  record is the record's own** (2026-11-29): the engine reaches it only through `earlierState`
  or `stateRecord?.deref()`, one comparison it paid already, and calls its methods. So a bundle
  that can never start one (an app without the React bindings) carries none of that code, and
  the methods are built with each record, inside `startStateRecord`: made at load they were
  1.5 KB of ready memory on every page, and a page that hydrates starts a record or two. While
  one is kept (`stateRecord`), the engine notes three things, each once: the value a root held
  before the first write to it (`registerAndReportRoot` calls `noteRootValue`), the nodes of a
  list's items by position before the first of them moves (`moveNodesWithItems` calls
  `noteItemNodes`), and the list a node belonged to before it was detached (`detachNode`).
  `hasRecordedChange` is set by a root's note only: every write reaches a root, and the copy of
  a computed list, which notes itself, leaves it as it was (a copy that catches up when no pod
  was written since the record started is no change). While `earlierState` is set, `.get()`
  and `.peek()` answer from the record (`readValueThen`: the keys that led to the node then; a
  computed pod is worked out from its sources as they were, and not kept: `readComputedThen`).
  It works because no value a pod holds when a record starts is ever changed in place
  afterwards: starting a record lets go of every copy the engine still owns (`forgetCopies`), and
  only copies made after that are changed in place. A position of a list is the position of then (`findItemNodeThen` in
  `getChild`): `rows$[0]` is the pod that was first then, not the pod of a later row that has
  moved up since, and a pod is made for the occasion where none was there. A computed pod
  with a comparator gives what it would have given then: its sources as they were, and the
  comparator asked about the value it held then (noted in the record when the pod takes
  another one: `noteHeldValue`). Only the React bindings keep one. It is held strongly from
  the moment a page
  starts to hydrate and while a hydrated component is on screen; when the last has left it
  is held only through a `WeakRef` (`releaseStateRecord`; decided 2026-11-28, kept until
  memory is needed: a `<Suspense>` part that still waits is hydrated from it
  for as long as the garbage collector leaves it, and a page that is gone keeps nothing
  alive). So `stateRecord` is a `HeldStateRecord`, the record itself or a `WeakRef` to it,
  both asked with `deref()` (never a shortened name: it is `WeakRef`'s own); a hydrating
  render holds the record strongly again or starts a new one once it was collected
  (`holdStateRecord`) (also the render of another root: see "A second root is hydrated like a
  late part of the first"), and an engine without `WeakRef` ends it at once. A write costs one
  comparison with `undefined` while there is none, and a `deref()` and a `WeakMap` look-up
  per root write while there is. The emptied `WeakRef` stays after a collection, at one call
  per root write until hydration starts again: clearing it would put a function in every
  bundle. Two cases still hold a record strongly for good: `startHydration()` on a page
  that never shows a hydrated component, and a hydrating render that is never committed. `writeUnrecorded(work)` keeps a write out
  of it: one that finishes creating a pod (an async pod shown as loading from its first render).
  The copy of a computed list is recorded since 2026-11-29: at its first write since the record
  started, `ComputedListCopy.hydrate` notes, as what the copy held then, what the computed list
  was then (`readAsOf`), so a row pod of a computed list answers as of then like any other. `tests/stateRecord.test.ts`.
- **A computed pod tells its readers through a list** (`computedPodsToAnnounce`), not from
  inside one another: a chain of thousands would otherwise be as many calls deep as it is long.
  The first pod is told at once and never goes into the list (a computed pod read by a satellite
  or a component, nearly every one, is such a first), and the list is never cut short
  (`length = 0` gives its storage up and the next pod allocates it again): `announceCount` says
  how many wait, and each slot is emptied as it is taken (2026-11-29). A reader that throws as it
  is told leaves the slots after it holding their pods until later announcements fill them.
- A queued satellite re-runs only if a dependency's `version` really changed. A computed pod that is
  recalculated to an equal value does not wake its readers.
- A compute function or `usePodValue` selector that throws is run again on the next read; the value from
  before the failure is never served. The same holds for a computed pod's comparator
  (`hasFailed` is cleared only after it has answered).
- An `onChange` listener follows writes, like every reaction: a launch that changes a pod and puts
  it back calls it once, with the same value twice, and so does a write of the same value that the
  pod's `shouldUpdate` accepted. (Skipping equal values was tried on 2026-11-28 and taken out the
  same day: both are documented.) A stopped listener holds on to no value.
- Reading a list item by position through the list (`list$[0]`) inside a tracked context also depends
  on the list's `length`, so positional readers re-run when the list resizes.
- Computed pods are lazy: a dependency change marks them stale and forwards the signal; they
  recompute on the next read. They subscribe to their dependencies only while something subscribes
  to them, so an abandoned computed pod is not kept alive.
- **A field of a computed pod is a computed pod of its own** (`ComputedPodNode.getChild`): made on
  first access, kept in the parent's `namedChildren` by name, with the compute function "read the
  parent, pick the field out" (`readChildValue`, so a field of `null` or of an atomic value reads
  `undefined`). Nothing else was added for fields: laziness, glitch-freedom, "an equal value wakes
  nobody" and "listens only while subscribed" are the computed pod's own, so a reader of
  `summary$.total` is not woken, and a computed pod that read it is not recalculated, when
  `summary$` changes in another field. Its `parent` and `keyInParent` are set for naming only
  (DevTools
  writes `Summary.totals.amount`); a computed node's value is never written through `parent`.
  Fields are by position in a list (`list$[0]` is whatever is first) and never go into
  `itemNodes`. No plain pod runs any of this: `PodNode`, the Proxy trap of plain pods and the
  launch code are as they were, which is why the Krausest call counts did not move.
- `holdSubscribers(heldSubscribers, work)` runs `work` as a launch whose woken subscribers go to the
  caller's set instead of the pending queue; the caller queues them later. It is internal (not
  exported from `src/index.ts`), so it is tree-shaken out of the core bundle.
- `onChange` listeners are tiny satellites: they are batched too, and receive
  `(value, previousValue)` once per launch.
- **An `onChange` listener records into the map it has** (`Satellite.readsAlike`, 2026-11-30):
  its effect reads its one pod on every run, so `runWithTracking` makes it no new map per run.
  With the two sets of the flush (above), a `.set()` that wakes one listener is 1.45 times as
  fast, measured as the copies were. Never into `NO_DEPENDENCIES`, the shared empty map that a
  satellite that has not run, a stopped one and a list row that has not rendered yet also hold:
  `runWithTracking` gives a listener that holds it a map of its own, and `disconnectSubscriber`
  empties the listener's own map while its run is under way and gives it the shared one only
  outside a run, where nothing records. `tests/dependencies.shared.test.tsx` holds the listener
  stopped and started, by itself and by its caller, and the rows; `pnpm test:freeze` makes a
  write into the shared map throw for the whole suite. Every other reaction gets a new map per
  run: one that reads other pods from run to run must let go of what it no longer reads, and
  marking the entries of a kept map cost what the map saves (tried and not kept).
- **What is started can be stopped and started again** (decided 2026-11-26).
  `satellite()` returns `[stop, start]`, `.onChange()` returns `[unsubscribe, subscribe]`, and
  the callback form of `liftoff()` returns `[cancel, land]` (`SatelliteControls`,
  `ListenerControls`, `LiftoffControls`: arrays, so the caller names both). Each function does
  nothing when called twice in a row. Starting is `connectAgain` in `src/satellite.ts`: a first
  run, with nothing remembered from before the stop, also when it is asked for from inside
  the satellite's own effect or cleanup (see "A satellite never runs inside its own run"). A listener that subscribes again is not
  called for the value it starts from; `land()` on a liftoff that still waits does nothing.
  The promise form of `liftoff()` and `useSatellite` return what they did.
- **A computed pod's error belongs to whoever reads it, at the read.** `haveDependenciesChanged`
  takes a refresh that throws for a change, so the reader runs and meets the error in its own
  code, where a `try` / `catch` catches it. `ComputedPodNode.get` records the read also when
  the refresh throws, in a `catch` that throws again (a reader that caught the error still
  depends on the pod); a pod that is up to date is read without a `try` at all (2026-11-29:
  the `finally` was a tenth of a chain of computed pods). A first subscriber does not mark
  a failed pod as current, and a success after a failure always moves `version` on, also for a
  value equal to the one from before. `tests/computed.errors.test.ts`.
- `launchPods` throws the error of its own work also when a reaction throws as the launch
  closes: the caller is owed that one.
- Dependencies are tracked bidirectionally and diffed on every run; `disconnectSubscriber()`
  removes the subscriber from every pod it read.

## Registry & restore (`src/registry.ts`)
- A root pod registers itself (weakly) on its first write, not on creation. `restorePods()` resets
  every registered pod and unregisters it (also from the `FinalizationRegistry`: a pod written and
  restored a million times leaves no entry behind).
- **A reset is checked before it starts and is one write per root.** What is listed and is not a
  pod throws `Rocket State: restorePods() takes pods` before anything is reset. A child pod
  listed in `except` is kept by writing its root once, with the initial value around what is
  kept (`findPartsToKeep`, `withValueAt`): the pod stays attached and its readers are not woken. A pod inside a
  list keeps the whole list (rows have no place of their own in the list's initial value), and the
  pod of an entry of a `Map` keeps the whole `Map` (2026-12-04: `hasFields` is `false` for one). So does
  a pod below anything that is not a plain object now or at the start (a list or an object
  that is `null`): that place is kept whole, the root itself when the place is the root
  (`findPartsToKeep`, one upward loop, with `hasFields`). The rule in one sentence: a reset
  puts a pod back, or keeps it, only in a place that is a plain object both now and at the
  start (2026-11-29; it built `{ length: 1 }`, an object with `Array.prototype`, or half an
  object before). The mark still names the pod that was listed, or the list it is in. A
  computed pod that is listed is never worked out. A kept key that holds `undefined` stays a key,
  and a kept key the parent does not have stays away (`NO_KEY`): a field the app took away is not
  given back its first value. Such a root is marked with a pair, `resetBy = [who, keptNodes]`,
  where a whole reset leaves `who` alone: a persisted pod that is still loading reads which pods
  the reset left out from it, and an async pod reads who reset it (`readResetOrigin`).
  **Marks add up** (`findPodsStillKept`): a pod is out of a reset for good only if every
  reset so far left it out, so after a whole reset nothing is, whatever a later reset keeps
  "as it is" (a sign-out, then a route change that keeps the session). And such a root stays
  in the registry also when it holds what it was created with: the bare `restorePods()` that
  follows must reach it.
- **`trackModifiedPod` makes no function.** One made there holds on to that call's `node`
  for as long as it lives, and the one the `FinalizationRegistry` was given lives for good:
  until 2026-11-28 the first pod a program wrote was never collected. Pods created with `restorable: false` (what
  `usePod` does) never register, but can still be reset through `{ only: [...] }`.

## React bindings (`src/react/`)
- **Every store is a `ReactStore`** (`src/react/readerStore.ts`, 2026-11-29): `SelectorStore`
  (`usePodValue`), `RenderTracker` (`<Satellite>`) and `RowList` (`<Satellite.Each>`) share one
  `connectStore` / `disconnectStore`, one `storeOnScreen`, one `subscribeStore`, and two
  functions: `storeFor(latestStore, StoreClass, ...)` gives a render the store for its
  arguments (the latest render's, else the one on screen, else a new one), and
  `useStore(store, isFirstRender)` reads it through `useSyncExternalStore` with one function
  for what the server rendered (`readServerSnapshot`), and says whether the render hydrates
  (`isHydratingRender`) or makes a string (`isMakingString`). It replaced a copy of each in every
  store: 0.38 kB of the React entry. **Every file of `src/react` and of `src/collections/react`
  takes React's namespace from `src/react/reactNamespace.ts`** (`import { React } from
  './reactNamespace'`), the one module that says `import * as React from 'react'` (2026-12-04).
  An app's bundler makes one namespace object of React for every *built* file that imports it
  (with esbuild a getter, its closure and its context for each of React's 44 exports: 4,388 bytes
  of ready memory for each object after the first), and the bindings are built as more than one
  file since `rocket-state/collections/react` shares their modules: the shared chunk and
  `react/index.js` both imported React, and a benchmark run measured the benchmark app 4,692 bytes heavier
  for it (and for 304 bytes of the switch's hooks), which cost the clear win over Recoil on ready
  memory. With the one module, one built file of each format imports React, which
  `tests/dist/packaging.mjs` checks; the size rows did not move by a byte and the call counts are
  the same. A named `import` from `react` next to it
  costs the same second object (4.4 KB, found earlier): types are imported with `import type`.
  The hooks that make a pod or a controller once
  do it through `useCreatedOnce` (a ref, never state: creating it must never schedule a render).
- **A render React does not commit changes nothing on screen** (2026-11-28). React renders a
  component and may never commit it (a transition that waits or is replaced, a component that
  suspends). Nothing a render does may therefore change what the committed screen is subscribed
  to or which function it calls:
  - A `SelectorStore` is for one source, one equality function and one label, for good. A render
    that passes another gets another store (`storeFor`), and React moves its subscription
    when it commits that render (the store's `subscribeStore` is another function). A new store is
    compared with the store on screen (`storeOnScreen`, until it is subscribed:
    `SelectorStore.connectStore` clears it), never with the
    store of a render that waits, and a render that passes the screen's source again gets the
    screen's store back: a cancelled preview leaves the selection its reference (2026-11-29).
  - A `RowList` is for one list node and one keying, for good, by the same rule (`storeFor`): a
    transition to another list that never commits left the list on screen frozen while one
    `RowList` was re-pointed. Its `storeOnScreen` follows the commit, not the subscription: a new
    `RowList` takes `latest.storeOnScreen ?? latest`, and its `commitEffect` clears it. React
    drops the subscriptions of a hidden `<Activity>` and keeps its rows; with the subscription
    rule, a list shown again after a render for another list that never committed got a new,
    empty `RowList` and mounted every row again, local state lost (the first version of the merge of 2026-11-29
    had that rule, and a review caught it before it landed; `tests/react.each.activity.test.tsx`).
  - A `RenderTracker` only adds to what it is attached to while it renders (`renderTracked`); a
    render that read fewer pods replaces `subscribeStore`, so React comes back at the commit, and
    `connectStore` keeps what the latest render read. `useTrackedRender` therefore renders
    first and calls
    `useSyncExternalStore` after. **The snapshot is asked of what the latest render read; only
    `run()` is asked of everything attached** (2026-12-09, `detectChange(tracker, reader)`).
    React reads the snapshot right after a render. A pod that render stopped reading is
    attached until the commit, and may have changed in the launch that caused the render
    (`showsDraft$.get() ? draft$.get() : saved$.get()`, with `draft$` written and `showsDraft$`
    turned off in one launch). Counted in the snapshot, that change was taken by the very
    render, `needsRender` stayed set with no render to come, and the next change of `saved$`
    told nobody: the `<Satellite>` stopped updating for good. A computed pod the render dropped
    is not worked out for the question either, so its error is nobody's. It cost the `react`
    row -6 bytes (11,899 -> 11,893: `detectChange` became a module function). Tried first: the
    current version noted for each dropped pod in the render (+18 bytes, 17 over the limit, and
    a dropped computed pod worked out in render). `tests/react.satellite.droppedRead.test.tsx`,
    and one case in `tests/react.olderReact.test.tsx`.
  - `useReducerPod`, `useAsyncPod` and `useSatellite` call the function of the latest render
    React **committed** (`useCommittedRef` writes its ref in an insertion effect, never in render:
    React 18 and later run every insertion effect of a commit before its layout effects, so every
    function is that commit's before a synced pod releases whoever its value woke. React 16.8 and
    17 have none: there a render notes the value (`refsToWrite` in `syncExternalStore.ts`), its
    layout effect writes it, and a synced pod's commit writes every value still noted right
    before it releases (`writeCommittedRefs`). Those versions render and commit in one go, so a
    note still there at a release is of the commit under way, and the notes are dropped in a
    microtask, so a render that never commits leaves nothing).
  - `useSyncedPod` compares with, and falls back to, the value React last committed
    (`committedValue`; its state lives in the closures of `createSyncedPod`, which gives the hook
    `[pod$, render, commit, settleOnUnmount]`): a value whose render is never committed is put
    back by the next render that commits and by the unmount (or hide), and reaches no
    listener. Taking it back wakes
    nobody (`takeBack`): every pod of the tree is noted before a render writes (`podsAtCommit`:
    its place and its version), and a held subscriber that last saw exactly those versions is
    given the versions of now, so releasing it runs nothing. (Listeners follow versions, so the
    two writes alone would call them with the same value twice.) A row's pod that the
    uncommitted write detached is put back at its place (`putPodBack`), over a pod that was
    made for the position meanwhile: the pod a component holds for a row is that row's again.
    Every render that writes takes back first, so its value is laid over what is on screen and
    never over another render's. A pod that holds something else with no write waiting (reset
    through `restorePods({ only })`) is given the committed value back by the next render in the
    same way (`putTreeBack`, shared with the copy of a computed list), and its readers, whom the
    reset woke as any write does, are told at the commit; only a waiting write has caches to give
    back (2026-11-29: `restoreCaches` ran with nothing noted and threw). A labelled synced pod
    reports to DevTools from its commit only, never from a render.
  - **Every cache worked out from a value that is taken back is given back what it held, and
    no other** (2026-11-29). From a write a render makes until it commits or is taken back, a
    cache that takes a value (a computed pod, a `SelectorStore`, the copy of a computed list)
    calls `notePreviewCache` (`src/tracking.ts`; `undefined` unless a synced pod waits, and asked
    for before the call), and is noted for a waiting synced pod only when what it read in that
    very run is a pod of that pod's tree (`podsAtCommit`) or a cache already noted for it
    (`noteCache` in `useSyncedPod.ts`; each waiting write has its own notes, `waitingWrites`). A
    take-back (`restoreCaches`) gives each noted cache the value from before and marks it stale,
    so a comparator is asked about what the pod held before the preview (one that keeps the
    larger value kept 100 for good); a computed pod's version moves on and its version from
    before joins the swap of `podsAtCommit`, so whoever last read it before the preview hears
    nothing and whoever read it during the preview runs again. A list copy takes back its value
    and its pods' places, and the swap covers its held readers: the row pod an editor holds is
    attached again and hears nothing. A cache that changed for another reason keeps what it has
    (noting every cache rolled an accepted value back in another root, an outside audit). A row pod
    that is put back is given back to every list of rows subscribed to its parent (told by its
    `rowsToRender` field, not by `instanceof`: a page that mirrors a value and shows no list
    must not carry `RowList` for the question).
  - A labelled `<Satellite>` reports to DevTools from its commit too, under the label of the
    render committed, whenever that render has one (given at mount, later, or changed). A render
    that a change caused notes the cause (`pendingCause`) and gives the tracker a new
    `subscribeStore`; React's re-subscribe at the commit (`connectStore`) reports it. No effect and no
    hook was added: an unlabelled `<Satellite>` pays one comparison on such a render.
  - `tests/react.concurrent.test.tsx` holds these; an outside audit's Chrome suites were the proof.
- `usePodValue` is backed by `SelectorStore`: it evaluates the pod / selector, compares results
  (`isEqual`), and tells React only when the result changed. A selector that throws during a flush
  is not rethrown there; React re-runs it during render (so a component being unmounted never fails).
  An equality function that throws is asked once per change, and every read throws what it threw.
  A computed pod that fails as a store attaches to it is attached to all the same (a `try`
  around `source.refresh()` in `ReactStore.connectStore`): its error belongs in React's render.
- `<Satellite>` is backed by `RenderTracker`: its snapshot is a counter, and the user's render
  function runs only inside React's render, tracked, once per render.
- **Hydration** (`src/react/hydration.ts`): while React hydrates server HTML it asks a store what
  the server rendered. The answer is the store's source run under `readAsOf` against the record
  of the state that was started when hydration started (see "A record of the state" above), once
  anything was written since. So a `<Suspense>` boundary hydrated after a pod changed keeps its
  DOM, and what the user typed into it: whichever pod it reads (also one nothing read before),
  however it reads it (`.peek()`, the pod of a row that has moved or left since), and also when
  the source throws for the values of now (a `SelectorStore` does not throw as it is made, and
  `useTrackedRender` holds its render's error until React has, or has not, asked). Lists
  (`<Satellite.Each>`) read current values, start the record like any hydrating component
  (in `useStore`, in the first render React asked about, unless a string is made), and count as
  hydrated components all the same (a route whose only reader was a list kept the record for
  good until 2026-11-28). The record is held only weakly when
  React has let go of the last store of a hydrated component (`countHydratedReaders`,
  looked at a microtask later: one commit exchanges a store for its successor, and
  `<StrictMode>` mounts effects twice), so a page that was unmounted does not keep what its
  pods held alive, and a part that still waits keeps its DOM unless memory was wanted first. **The
  function React asks for what the server rendered answers the same twice in a row**: React
  asks twice in development and logs an error when the answers differ, so
  `readServerSnapshot` only notes that it was asked, and a tracked render works out
  its hydrated value (which may move its counter, `readTrackerWhenHydrating`) once the hook call
  is over; a `SelectorStore` keeps its answer per store (`valuesWhenHydrating`, a `WeakMap` made
  at the first answer: most pages never hydrate). Hydration starts at `startHydration()` (exported,
  decided 2026-11-28; the docs say to call it right before `hydrateRoot()`), or else
  at the first render in which React hydrates a component of ours, committed or not
  (`useStore`).
- **A second root is hydrated like a late part of the first** (2026-11-30). Nothing in React's
  public API tells a root's first hydrating render from a late `<Suspense>` part of an earlier
  root: `useId()` gives `_R_1_` in both without an `identifierPrefix`, and a render that hydrates
  while no hydrated component is on screen is also the late part whose shell has left. Nothing
  tells HTML that came with the page from HTML made later either: the library sees the same calls
  (`tests/react.hydration.roots.test.tsx`). So a
  root is hydrated from the record being kept unless `startHydration()` is called right before its
  `hydrateRoot()`. That call is right for HTML newer than the page and wrong for an island whose
  HTML came with it, and it starts over for every part still waiting, in every root. Tried and not
  kept: a pod made by `pod()` after the record started, read as it is at its first hydrating read.
  It makes an island whose code and pod arrive later right without the call, makes a pod changed
  before a late part first reads it wrong, and cost 6 bytes over the React limit.
- **A string render is told from a hydrating one** (`useIsRenderedToString`). React asks a store
  the same question in both (`getServerSnapshot`), and gives no way to tell them apart, but a
  component gets a function of its own from every `useTransition()` on the client and the same
  one from every call while a string is made. So a component whose first render was asked what
  the server rendered calls `useTransition()` twice, in every render, and compares
  (`isFromServerHtml` on the store, settled in that first render, in `useStore`, its one call
  site: the second hook of this package that is called inside an `if`; a component of an app
  that never hydrates calls none). A string is made from what the pods hold now, also in a
  browser or a test with a
  `window`, however long ago the page was hydrated. No React internal is touched: if a future
  React gave the string renderer a function per call, a string made in a hydrated browser page
  would show the hydrated values, and `tests/react.hydration.test.tsx` would say so.
- A computed list that fails is met by the component that shows it: the `listCopier` satellite
  catches the error and empties the copy, and the render that follows reads the computed list
  (every render does, see the copy below) and throws into the nearest error boundary.
- A labelled `usePod()` reports to DevTools only while its component is on screen
  (`LabelHolder.isOffScreen`, `useReportsWhileOnScreen`: one of the two hooks in this package
  that are called inside an `if`, which is settled when the pod is created, in `usePod` and in
  `useRefPod` alike; the other is `useIsRenderedToString`, see "A string render is told from a
  hydrating one"). Being called inside an `if` is also what keeps the React Compiler from
  compiling those two hooks (the library pass of `pnpm test:compiler` fails if anything in
  `src/react` is compiled). A pod made by a render that
  was never committed must not report under the label of the one that was.
- **`<Satellite.Each>` has one subscriber per list, not one per row** (`src/react/rowList.ts`,
  `src/react/listRow.tsx`). `RowList` is the store the list's component reads and is attached to the
  list's node and to the node of every item on screen. A row is a `ListRow` record plus `SatelliteRow`,
  a plain function component with one `useReducer` and **no effect, no ref, no `memo`**: a thousand
  rows mount and unmount without a subscribe, an unsubscribe or a React effect. Do not add a hook
  with an effect to `SatelliteRow`.
  - When an item reports a change, the list asks that item's row whether it read what changed
    (`hasItemChanged`: `rowNode.version` against the version the row rendered, then the row's own
    reads; a row that read its whole item is settled by one look-up. A row that read its whole
    item and nothing else (nearly every row) still keeps its map of one entry (2026-12-02):
    dropping it (2026-11-30 to 2026-12-02) saved 92 bytes a row, about 92 KB of a 1,000-row
    list, and made the keyed swap's script about 3% slower for the same calls, because React's
    walk of the moved fibers (`getHostSibling`) ran about 6% slower in a heap without those maps
    (bisected; a benchmark run read five swap wins as ties); the swap row was chosen
    (2026-12-02). `ListRow.isSubscribed` is declared and never set).
    Rows that did are put in line
    (`rowsToRender`) and the list's snapshot moves. The list's shape is looked at at **every**
    change the list's node reports, also in the middle of a launch. Without a key function the
    shape is the number of rows, and a launch that removes a row and adds another ends with the
    number it began with while every row after the removed one has moved: only the write in
    between shows it. (Looking only at the first change of a launch and when it closed was tried
    on 2026-11-25 to save a hundred calls, and showed a blank row for such a launch;
    `tests/react.each.random.test.tsx` found it the same day.)
  - **On React 19 and later the few changed rows of a launch are told to render as their items
    are written; before React 19, from a commit** (2026-11-30). React 19 renders its sync,
    continuous and default lanes as one pass (`getHighestPriorityLanes` takes `lanes & 42`
    together; read in the 19.0.0 and 19.3.1 sources), so a row's `useReducer` request made
    from the flush lands in the pass every `usePodValue` reader renders in: in a click, a
    timer, a promise, a microtask, a continuous event, a layout or passive effect.
    `RowList.run` tells a launch's rows right away when `changes * 12 <= rows` (a change is
    one that a row's item reported: a list of 10,000 rows takes up to 833 changed rows of one
    launch this way, 834 go to the list's render), and the list itself does not render: one
    commit instead of two, the row and every reader of its pod in it. Select row 5.24 -> 4.67
    ms at 4x (80 interleaved samples each; Legend 5.61); library calls per click 112 -> 83 and
    React's 17,555 -> 17,141, the other eight rows calling exactly what they called; the jsdom
    "update one field" row +7.5% over Legend's `For` with React's development build, +31%
    with its production build (four runs, Legend first and last).
    Some requests are not rendered with the urgent lanes: one made inside a transition (it
    waits for the transition), during another component's render (React keeps it for the
    pass after), in an idle-priority event, for a row in a hidden or suspended tree, or for a
    root with no urgent work of its own. So the rows told in a task are noted (`rowsToldNow`)
    and looked at again in a microtask: a row that has not rendered and is still on screen
    is told again from there, outside any transition, and its list's counter moves, so React
    renders the list at once and the row with it, before anything is painted. Such a row
    renders twice (the second time with the transition, say), never late. "Still on screen"
    is asked of the committed rows (`committed.rowElements[keyInParent].props.listRow`): a
    told row the list builds anew in the same pass (a parent renders it, an inline render
    function, a launch that removes another row, a satellite that adds one in the same
    flush) keeps `needsRender` for good, and putting it in line rendered and committed the
    list once more for nothing, after a synchronous `act()` had returned, where React warns
    of an update not wrapped in `act()` (found in review: 2 commits where there had
    been 1). React renders the urgent lanes in a microtask it asks for with the first request
    of a task, which then runs before the look; where it renders later (a request made during
    a render, under `act()`, a request for the default lane alone, which React renders in a
    task of its own), the look tells the row again although it was about to render: work,
    never a row left out.
    What this costs, in short: wherever a row's first request is not urgent (a transition, an
    idle-priority write, a boundary that suspends again, hydration with a part still waiting),
    one more commit and one more render of the row (a transition: 3 commits against 2);
    `flushSync()` right after a write made in a transition returns with the row a microtask
    behind; and a write made by another component during its render still gets React's
    "Cannot update a component while rendering a different component" error (2 commits
    against 3), while a row that writes its own item during its render no longer does.
    In detail: a write inside `startTransition` takes 3 commits where it took 2, and the
    row renders twice where it rendered once (two transitions before the first commits: 5
    and 3, against 4 and 2). Measured interleaved in Chrome at 4x: one or fifty rows of
    1,000 written in a transition, 10.93 against 10.58 ms (+3.3%) and 15.30 against 14.88
    (+2.8%); of 10,000 rows, +0.3% and +0.4%. In jsdom, which has no layout and no paint,
    +71% at 1,000 rows and +105 to 116% at 10,000 (React's production build): the row's
    second render walks every sibling row once more. And one more: `startTransition(write)`
    then `flushSync(() => {})` shows the readers when `flushSync` returns and the row a
    microtask later (the bindings cannot render synchronously without react-dom, which React
    Native does not have); nothing is painted in between.
    The check is `React.use !== undefined` (`use` came with React 19). It takes for granted
    that a `react` that has `use` renders the default lane with the sync lane. If a later
    React splits them again, production stays correct and gets slower: every told row would
    be caught up by the look, 3 commits and 2 renders where 2 and 1 were. The tests that
    depend on it say so loudly (`tests/react.each.onePass.test.tsx` expects 1 commit), but
    only on a React the matrix runs: whoever adds a React version to the matrix, look there
    first. `tests/react.each.beforeReact19.test.tsx` runs the list's tests with `use` hidden,
    so the path of 16.8 to 18 is checked by a plain `pnpm test`; there `run` computes one
    `false` and does what it did. Before React 19 React renders the default lane in a pass of
    its own: a request from the flush outside an event would be rendered after the readers'
    pass and then once more, three passes where two are, so there `RowWaker` alone tells the
    rows.
    `RowWaker` renders nothing and sits after the rows of a non-empty list; its layout effect
    dispatches the rows in line (all of them before React 19; on 19 the rows a commit put in
    line, `watchRow`, and the rows of a launch that reports more than a twelfth of the rows as
    changed while few rows read what changed: those are put in line for `RowWaker`, two
    commits, as before React 19). A dispatch made inside a commit is urgent in React whatever started
    the change, so rows update in the same paint as every `usePodValue` reader, also for a
    write made in a timer or a transition. The layout effect is in `RowWaker`, not in the
    list's component, because a layout effect on every page load makes V8 compile React's
    commit code at startup (39 KB of ready memory).
    Tried and not kept: telling the rows from the flush and rendering the list all the same
    (select row 4.82 ms against 4.67, 2 to 5% slower in jsdom); a catch-up that put the row in
    line for `RowWaker` (a transition took 4 commits: the look now tells the row itself);
    rows in fixed keyed groups, so that React looks at one group only (a row that moves to
    another group, as a swap of rows 2 and 999 does, is mounted again, losing its state and
    its DOM node); a row told one by one per write instead of per launch (100 changed rows of
    600 were split, half told and half left to a `RowWaker` pass: 2 commits).
  - **Many rows, or the rows of a short list, are built anew in the render that is running.** The
    list's component is rendering anyway (its snapshot moved), and a new `ListRow` in a new element
    with the same key makes React render that row in the very same pass: no dispatch, no second
    pass. It costs React a look at every row of the list (about 0.09 µs each) where a dispatch
    costs about 1.1 µs per row plus a second pass (about 50 µs; all three worked out from
    side-by-side benchmark runs of the two ways on 2026-11-24), so the list builds anew
    when `rows < 12 * rowsInLine + 512` (`ROWS_PER_REBUILT_ROW`, `ROWS_PER_SECOND_PASS` in
    `src/react/rowList.ts`). On React 19 there is no second pass to save, and a launch's rows
    are told as they are written when `12 * changes <= rows` (see the bullet before); a row
    reaches the list's render only when a launch changed more than that, or when a commit
    put it in line (`watchRow`), and this expression decides for those, and for every row
    before React 19. The twelfth was measured for the middle of the range on 2026-11-30,
    where rows that the list built anew in one pass are now told one by one, against the
    tree before, interleaved: Chrome at 4x, 10 to 80 changed rows of 1,000, 1.2 to 4.1%
    faster (20 samples each); 400 and 800 of 10,000, 2.6 and 1.6% faster (10 each); jsdom,
    React's production build, both orders pooled, 4 to 9% faster at 1,000 rows and 1 to 5%
    at 10,000. Nowhere slower, so the cut-off stays. (A list of 300 rows with one changed
    row: 25% faster in production jsdom, where the list built the row anew in its render
    before.) While the list's shape is the same, that render is
    `rebuildRowsInLine`: a copy of the committed rows in which each row in line is replaced by a
    new one with the same key (the `keyExtractor` is not asked, and no other row is looked at:
    the list was told of every item that changed, which is also all the dispatching way relies
    on). When the shape changed, the loop of `renderRows` builds a new row wherever the item is
    another object than the one the committed row was built for and the row read what changed.
    A surviving row is looked for where it was, then where one removal or insertion would have
    put it (`shift`), and then at `nextCommittedIndex`: the first committed row, after the one
    found before it, whose item is still in the list. One write (or one launch) can add rows in
    two places, or remove some and add others, and until 2026-11-26 every surviving row past
    the first such place was built anew and rendered again (a filter of a long list rendered
    most of what it kept). A launch can also remove as many rows as it adds: the list is then
    as long as it was while its rows are other rows. `haveNodesMoved` (the list has another
    `itemNodes` array than the committed render saw) says so: without a key function it is
    part of "same shape" (the row count alone said "nothing to do", and a list of 512 rows or
    more kept the old rows on screen until 2026-11-27), and it lets surviving rows be looked
    for where `shift` is 0. That third look is written in line and starts at -1 while no node
    has moved, so the new rows of an append pay one read for it and no call:
    `profile.mjs --calls` gives the same counts for all nine benchmarks.
    Measured on "partial update" (100 of 1,000 rows): script 4.37 -> 4.10 ms at 4x with the
    loop, and 4.06 -> 3.84 with the copy (2026-11-25, 120 samples side by side, where MobX
    takes 4.15).
  - What a render produced becomes `committed` only in an effect (`commitRows`): a render React
    abandons must not change what the next one is compared with, and must attach nothing.
  - A row that reads a pod **outside its own item** (another pod, a computed pod, a sibling, the
    list's `length`) returns its output next to `<RowSubscription>`, which reads those pods again
    through `useTrackedRender` (so the ordinary `RenderTracker` subscribes to them) and whose commit
    tells the row to render. A row that returns an array or a `<>...</>` always gets that slot, empty
    or not, so its children keep their place when it starts or stops reading outside pods.
  - A row whose item left the list is never asked to render: it is not on screen at the commit.
    And `<RowSubscription>`, which is told of a row's outside pods before its list may be, tells
    the row only while the row's position is in its list (`keyInParent in
    Object(parent.currentValue)`, 2026-11-30). On React 16.8 and 17 an update made outside an
    event renders and commits at once, so a launch that wrote an outside pod and then took the
    item out had each old row render with its item gone before the list had removed it: 601
    calls in the random model's seed-119 variant (a list read with another pod, written in a
    timer), found by the React matrix. The node of an item that left is detached, but a node
    past the end of a shorter list of plain values, or in a list inside an item that left, still
    has its parent, so the test is the position, not the parent.
    `tests/react.each.legacyRoot.test.tsx` makes the installed React render as a legacy root does
    (`flushSync` around every dispatch outside a commit), so `pnpm test` shows it. A component
    inside a row that reads pods itself (`usePodValue`, a nested `<Satellite>`) can still render
    once with the item gone on React 16.8 and 17 in that same launch: each such store renders by
    itself before the list removes the row, and batching React's updates would need `react-dom`,
    which React Native lacks. React 18 and later batch, and are not affected; the row function
    itself never is.
  - **An empty slot has no row** (2026-11-29): `renderRows` asks `item === undefined && !(index in
    items)` (one comparison per row of a dense list), calls neither function for a slot, and a
    row on screen whose slot is empty now forces a new result. Filling or emptying a slot keeps
    the length, so an unkeyed list that had an empty slot at its last render (`hasEmptySlots`)
    has `~shallowVersion` for its shape, which no length equals.
  - **Tried and not kept (2026-11-24): rows without any hook**, every changed row built anew and
    never dispatched to. Select was 2 to 4% slower (React compares 1,000 children where it
    otherwise only copies them) and swap's script 7% slower (without a hook object per row V8 lays
    the row fibers out so that React's `getHostSibling` walk is slower). What was kept from it is
    the rule above: build anew only when that is less work than dispatching.
- **Rows are handed to React as one keyed group, and unchanged rows as the very same element.** A
  brand-new set of rows (an empty list filled, every item replaced) is a new `Fragment` with a new
  key, which React inserts in one go; inserting rows one at a time into a parent already on screen
  walks the remaining rows for each (50 million steps for 10,000 rows). A row whose node, key and
  kind are unchanged is returned as the element React already has, which React skips without
  comparing; when nothing has to be added, removed or re-keyed the whole group is returned as it
  is. A row of an unchanged item is taken over without a look at the row itself while the list
  still has the `itemNodes` array the committed render saw; if no row was added or removed
  either, the rows start as a copy of the committed ones and only the positions whose item is
  another object are written (a swap of two rows of a thousand looks at two rows and writes
  two).
- **A computed list is followed through a plain copy of it** (`src/react/computedList.ts`).
  `RowList` follows a list through the writes made to it and reads its node's fields directly,
  never bringing a lazy value up to date, so it cannot follow a computed list; and it is the
  code the benchmark runs, so it was not taught to. `SatelliteEach` asks once per render whether
  the pod's node is a `ComputedPodNode`, and then gives `RowList` a `ComputedListCopy`: a plain,
  `restorable: false` list node holding the very array the computed list holds, one per computed
  list (a `WeakMap`). While anything in the copy is subscribed (the copy itself, or a row pod an editor
  holds: `isFollowed` walks its nodes, asked when the root's last subscriber leaves and at each
  copier run, never on a plain pod's subscribe path), a satellite (`listCopier`) hydrates it
  with every new result, so the rows get everything a written list gives them (item pods that
  follow their items, a row woken only when its item is another object). **Every render that
  reads the copy brings it up to date itself** (`copyOfComputedList`, 2026-11-29), inside
  `holdSubscribers` into `heldCopyReaders`, so nothing is woken from render; they are told at
  the list's commit (`releaseHeld` from `RowList.commitEffect`, asked before the call, so a page
  of plain lists never compiles it) or at the copier's next run.
  (A `useSyncedPod` write holds the copier back until its layout effect, and the list rendered
  in that commit showed the rows of before.)
  Rows get read-only item pods. For a plain list the only addition is that one `instanceof`.
  `ComputedListCopy` and its helpers are made by `createListCopies()` the first time a computed
  list is shown (2026-11-29: 1.4 KB of ready memory on a page that shows none).
  A list pod matches a new array of the same length to the old one by position, which is right
  for a sort or an item replaced where it was, and wrong for a computed list that lost one item
  and gained another: every row between the two would be another item's. `takeResult` then
  gives the copy the items that stay first (another length, so each pod follows its item) and
  the whole result after it, in one launch.
- **An emptied list is rendered twice: first as an emptied group, then as nothing.** A group that
  stayed mounted would hold a thousand dead rows on React's second fiber copy (2.6 MB after five
  create and clear cycles against 2.0 MB), so an empty list ends up rendering `null`. But the rows
  are not removed together with their group: React's loop over a deleted subtree is entered once
  per subtree, and V8 optimises a function by how often it is called, so one subtree of 9,000
  fibers is taken down by slower code than a thousand subtrees of nine (clear rows: script
  14.8 -> 14.5 ms at 4x). `commitRows` asks for the
  second render when it commits an emptied group.
- **A list that has never had a row returns `null` before `renderRows` is called** (`hasNoRowsYet`
  in `src/react/rowList.ts`). V8 compiles a function when it first runs, and `renderRows` is the
  largest function a page with a list runs while it loads: not entering it keeps 2 KB of ready
  memory (1,375.6 -> 1,373.6 KiB in the benchmark app). The list is subscribed all the same.
- **`<Satellite.Each>` over a `Map` or a `Set`** (2026-12-04, `src/collections/react/`, reachable
  from `rocket-state/collections/react` only): one row per entry, in the collection's order,
  `(value$, key)` with `value$ === map$.get(key)` and the key as it is; for a `Set`, `(item$,
  item)` with a read-only pod of the member. A row keeps its state and DOM node for as long as
  its key is in the collection; a new order moves rows; only a row that read what changed
  renders, and the component that renders the list never does.
  - **How the list's component gets there.** The switch sets `collectionHooks.renderEntryRows`
    (a field of the core's `collectionHooks` object in `values.ts`, not a `let` of `src/react/`:
    one could only be set through a function made at load). `SatelliteEach` reads it after
    `getPodNode` and before any hook: an app without the switch pays that comparison with
    `undefined`, and `profile.mjs --calls` printed the same counts for 01 to 09 (03: 4,042).
    `useEntryRows` answers `undefined`, before any hook, for a pod it does not list (anything
    but a `Map`, a `Set`, `null` and `undefined`; a computed pod is asked what it holds now, see
    "A computed `Map` or `Set`" below); for one it lists it
    calls the hooks the list's path calls, in the same order, on the same ref (`useRef`,
    `useEffect(commitEffect)`, `useStore`). One component can therefore change hands between the
    two: a pod that holds `null` (listed here: a `RowList` reads no shape in what is not a list,
    and would not render for a `Map` that arrives) and then a `Map`, or then a list
    (`readKeysVersion` counts a list as other keys, so the list renders and hands it back).
    `storeFor` keeps the two kinds of store apart by `isFor`'s second argument (`undefined` for
    `EntryRows`, a boolean for `RowList`), and `EntryRows`' snapshot is below zero
    (`~updateCount`): React throws away a render in which no hook's state changed, and a new
    `RowList`'s `0` equal to the `0` an `EntryRows` had rendered showed nothing when a list
    arrived in a pod that held `null` (`tests/react.collections.places.test.tsx`).
  - **The store** (`entryRows.ts`, and `entryRowsCommit.ts` for what runs in the commit):
    `EntryRows`, a `ReactStore` written as `RowList` is (one
    subscriber per collection, attached to its node and to the node of every entry on screen;
    `storeOnScreen` follows the commit; `connectStore` attaches the committed rows again and
    looks for a change; `disconnectStore` lets go of every child of the collection's node). The
    rows are the list's (`ListRow`, `SatelliteRow`, `<RowSubscription>`, `hasItemChanged`, as
    they are); what is new is that a row is found by its entry's node (`entryPositions`) where a
    `RowList` finds it by position, keyed by its node's `rowKey`, numbered below zero. Taken
    from `RowList` (`renderEntryRows.ts`): the same keys and rows in line give React the group
    it has and `<EntryRowWaker>` tells the rows from its commit, or, past the cut-off of
    `ROWS_PER_REBUILT_ROW` and `ROWS_PER_SECOND_PASS`, the rows in line are built anew; a row is
    handed to React as the very element it has unless it read what changed; rows none of which
    was on screen are a new keyed group. Not taken: the React 19 one-pass rows (`wakeIfChanged`
    and `rowsToldNow` are `RowList`'s, and look rows up by position): entry rows are told from a
    commit on every React, one commit more than a list's on 19; and the emptied group rendered
    twice (an emptied collection renders `null` at once). A key taken out and put back in one
    launch keeps its row and element, which renders once (its node held `undefined` between).
  - **"The keys changed"** (`collectionKeys.ts`): `readKeysVersion(node)`, a count per node in a
    `WeakMap` (`KeyOrder`: the value the count is up to date with, and the count), made when a
    row list first asks. One entry written keeps it up to date (`noteKeysWritten`, from
    `writeChildOrEntry`: a key arrived or left exactly when the size changed; a size read per
    entry write, and a look-up when the write copied the collection or changed its size); a whole
    new value is compared with the keys seen, once, at the next read. `shallowVersion` could not
    say it: every entry write moves it. The count keeps the last value it saw alive until it is
    read again (one value per node a list ever showed).
  - **What `src/react/` learned** (bytes of the `react` row, measured in one tree with and
    without the change: 11,872 -> 11,956): the read of `renderEntryRows` in `SatelliteEach`
    (13); `<RowSubscription>` asks `has(key)` of a parent that has one,
    `parentValue?.has?.(keyInParent) ?? keyInParent in Object(parentValue)`, since a key of a
    `Map` is no property (12; a list has no `has`); and, without the switch, `hasNoRowsYet`
    throws `Rocket State: call enableMapsAndSets() from 'rocket-state/collections/react' to list
    a Map or a Set` for a `Map` or a `Set` (59), in a branch only a value whose `length` is
    there and not `0` enters (a non-empty list's first render pays one comparison more). (Since
    2026-12-04 that branch calls `rejectWithoutCollections(items)` without asking
    `collectionHooks.renderEntryRows` first, and `rowList.ts` no longer imports
    `collectionHooks`: once either switch is on, the collections' code takes every `Map` and
    `Set` before `hasNoRowsYet`, an instance of a subclass and a computed pod included. The
    `react` row went 11,903 -> 11,900 with that change alone, every other row unchanged; see the
    bytes under "A computed `Map` or `Set`" for what it reads with the rest.) A pod
    that holds `null` and then a `Map`, without the switch, shows nothing until the list's
    component renders again, and throws then. The other rows moved by -3 to +4 bytes (the chunks
    the two entries now share, and the new short names); `collections` +58 (the count's upkeep
    and a member's value), `collections + react rows` 6,816 -> 9,827.
  - **Types** (`src/react/entryListTypes.ts`): `Satellite.Each` is `SatelliteEachComponent`,
    three call signatures (`SatelliteEachMapProps`, `SatelliteEachSetProps`, then the list's
    `SatelliteEachProps` last, so that a misused list is named by the list's form); the value's
    type is read from `peek()` (`ReturnType` of a `Map` pod's `get` would take `get(key)`). No
    `keyExtractor` for a collection. A computed pod is a `ReadonlyPod` in the types, so a
    computed `Map` is accepted, and its rows are given `ReadonlyPod<V>` (and a computed `Set`'s
    `ReadonlyPod<T>`), which is what they get at run time (next point).
  - **A computed `Map` or `Set`** (2026-12-04, `computedEntryRows.ts`; the rule: a kind of pod
    works wherever a pod works). One row per entry in the computed collection's
    order, and **a row's pod is `computed$.get(key)` itself** (`getComputedEntry`; for a `Set`,
    the computed pod of the member, which only rows reach): the same pod the app has, read-only,
    worked out from the collection, waking nobody for an equal value. How it is followed:
    - `kindToList` (`listedCollection.ts`, also used by `rejectListWithoutRows`) works the
      computed pod out in the list's render (`peek()`: bringing a computed pod up to date tells no
      reader, so nothing is woken from render and no `holdSubscribers` is needed; its error is
      the render's and reaches the nearest error boundary, as a computed list's does).
    - The store is attached to the computed pod alone (`EntryRows.isOfComputedPod`), not to its
      entries' pods: a computed pod passes "may have changed" to every entry pod at every change,
      and each tells its readers only once until one of them reads it back, so attached to each
      the store would hear N calls and depend on reading every one again. When the computed pod
      says it may have changed, `run()` (the launch closed) works it out
      (`lookAtComputedRows`), compares the keys (`readKeysVersion`, through the snapshot) and,
      while they are the same, asks every row on screen whether its entry, worked out, is another
      value (`hasEntryChanged`: `refresh()` first, which does nothing on a plain node; a look-up
      per row, as the downward pass of a whole new written `Map` is). Only rows whose entry
      changed render; the parent never does. `connectStore` and `watchRow` work the pod out
      before attaching and comparing (a computed pod takes itself to be up to date when a
      subscriber attaches), so a change between the render and the subscription is seen.
    - The list's render builds anew, in that render, every committed row whose entry is another
      value (`findRowsToRebuild`, always rebuilt, never told from `<EntryRowWaker>`): a
      `useSyncedPod` write made in this very render holds the launch until its layout effect, and
      the rows are still current in the layout effect of that commit. Nothing is told from there:
      a render React does not commit leaves those rows to `lookAtComputedRows`, which finds them
      again (`tests/react.collections.computed.test.tsx`, with a transition that never commits).
    - A computed collection's rows render only while their key is there
      (`renderWhileKeyIsThere`, the row's render function as `entryRowKind` builds it): on React
      16.8 and 17 a launch that writes a pod a row reads besides its entry and takes the key out
      has `<RowSubscription>` tell the row before the list takes it away, and its look at
      `has(key)` reads a computed pod's value before it was worked out. Such a row renders
      nothing, reading its entry alone, until the list takes it away
      (`tests/react.collections.legacyRoot.test.tsx`).
    - Not taken: the plain copy a computed list's rows follow (`computedList.ts`), which would
      have been a few lines (`takeResult` hands a `Map` to `hydrate` whole) and every written
      `Map`'s rule for free, but whose entry pods are not `computed$.get(key)`, at the cost of a
      second node per entry, a satellite and a whole downward pass per change; per change it does
      the same look-up per entry this does. Attaching the store to every entry pod: see above.
    - `computed$` that holds `null`, a list (handed to the computed list's rows, and back), or
      throws (at first or later, also between the render and the subscription) are in
      `tests/react.collections.computed.test.tsx`, with `<StrictMode>`, `<Activity>`, hydration,
      a string render, and the computed pod and its sources let go of once the list is unmounted.
      `tests/react.collections.random.test.tsx` has five computed `Map` variants (small, rows
      that read another pod in `<StrictMode>`, 600 entries, a timer, a transition) and two
      computed `Set` variants.
    - Bytes (one tree, before and after the work of 2026-12-04 on computed collections, the
      subclass error, `hasNoRowsYet` and the stand-in keys): `collections` 6,955 -> 7,064,
      `collections + react rows` 9,925 -> 10,224, `react` 11,903 -> 11,901, `core` 6,341 ->
      6,336, `reducer` 4,890 -> 4,883, `async` 5,619 -> 5,616, `devtools alone` 3,279 -> 3,275,
      `core + devtools` 7,232 -> 7,221, `core without persist` 4,938 -> 4,930. **Code in
      `src/collections/` moves the other rows**: esbuild hands out the short names of
      `INTERNAL_PROPERTY_NAMES` by how often each is used in the whole build, and the
      collections' entries are in that build, so a use of `keyInParent` there can give a name
      the `react` entry uses a longer one (listing `isOfComputedPod` took a one-letter name from
      `heldCopyReaders`; left unlisted, the one-letter names are as before and the two-letter
      ones are dealt out in another order). The `react` entry's own code is 3 bytes smaller
      (11,900 measured with the `hasNoRowsYet` change alone); with the rest it read 11,899 to
      11,902 from one equally readable variant to the next.
  - **An instance of a subclass of `Map` or `Set` is refused** (2026-12-04): given to
    `<Satellite.Each>` (also held by a computed pod), it throws the Map syntax's own
    `Rocket State: an instance of a subclass of Map or Set is one value: ...`
    (`SUBCLASS_IS_ONE_VALUE`, from `kindToList`), with either switch; it showed nothing before.
  - **Tried and not kept.** The prototype's component chosen before any hook (`SatelliteEach`
    returning `<SatelliteEachEntry>` for a `Map`): a pod that holds `null` and then a `Map`
    changes one component's hooks, which React refuses. Its key comparison at every change of
    the collection (a pass over the keys): replaced by the count.
  - `tests/react.collections.*.test.tsx` (`map`, `set`, `places`: what a row reads and where the
    collection is; `react`: commits, `<Activity>`, `<StrictMode>`, hydration; `legacyRoot`: React
    16.8 and 17; `off`: without the switch; `types`; `random`: seeded writes to a `Map` and a
    `Set` against a plain model), `tests/dist/collectionsStripped.mjs` (no code of the rows
    without the entry; the built entry renders a `Map`'s and a `Set`'s rows in jsdom, bundled
    from ESM and required as CJS).
- `<Satellite.Each>` with `keyExtractor` renders its rows again when the list or one of its direct
  items is replaced (`shallowVersion`); without it, rows are keyed by their item's node (`rowKey`) and
  only a different number of rows does. A render function declaring exactly `(item$)` is not passed
  the index, so its rows do not re-render when their position shifts.
- The stores use React's `useSyncExternalStore` when it exists (18 and 19) and
  `useStoreOnOlderReact` in `src/react/syncExternalStore.ts` otherwise (a counter and two commit
  effects). `tests/react.olderReact.test.tsx` runs that version on the installed React.
- **React Compiler:** the functions whose result depends on pods or on a store, not only on their
  arguments (`useTrackedRender`, `SatelliteComponent`, `SatelliteEach`, `SatelliteRow`,
  `RowSubscription`, `useStoreOnOlderReact`, and `useEntryRows` of `src/collections/react/`,
  which the library pass does not compile but would refuse anyway), `useStore` and `usePodValue`, which call a hook
  inside an `if`, and `useSyncedPod`, whose `render` must run in every render, start with the
  `'use no memo'` directive. The compiler
  cannot see what they read; compiled, they return a cached result and stop updating. The directive must
  survive into `dist/` (it does: the build is not minified). A new component or hook that renders
  through `RenderTracker` needs it too; `pnpm test:compiler` fails if one is compiled.
- `useSyncedPod` mirrors a React-owned value into a read-only, `restorable: false` pod. It writes
  the pod **during render** (so reads in the same pass are current) through `holdSubscribers`
  (`src/tracking.ts`), which updates nodes and marks stores / computed pods stale but collects the
  woken subscribers instead of flushing them. They are released in a layout effect (passive effect
  on a server), and on unmount for a render that never committed. Never notify React or run a
  satellite from render: React warns, and an abandoned render must have no visible effect.
  The comparator is applied by the hook with the latest render's function; `identify` is read once.

## Async pods (`src/async/`)
- An async pod remembers one set of arguments: `initialArgs` seeds them, `.fetch(...args)` replaces
  them by position (`undefined` or an omitted trailing argument keeps the old value), `.refetch()`
  repeats them. `refetch` takes no arguments.
- Only the request in flight may write. A replaced, cancelled, reset or unmounted request settles
  into nothing, and its rejection never reaches `error`. The promises of `.fetch()` / `.refetch()`
  never reject and resolve when the request settles or is cancelled.
- `onCancel(fn)` registers, from inside a fetcher, how to cancel that request. It relies on one
  module variable (`requestBeingStarted` in `src/async/request.ts`) that is set only around the
  synchronous call of the fetcher and restored in `finally`. `rocket-state/react` and
  `rocket-state/async` must load the same copy of that module; `pnpm test:dist` checks the built
  ESM and CJS files for this.
- The cancel function receives one of four shared, frozen `CancelReason` objects (`replaced`,
  `cancelled`, `reset`, `unmounted`). There is no option that decides when to cancel: the developer
  reads the flags. Every registered function is called exactly once, even if one throws.
- A reset is read from the state node's `resetBy` mark (`applyReset`), before every call and when
  the pod's readers run, whichever comes first: a `.refetch()` in the launch of the reset
  already repeats the initial arguments, `except: [user$.data]` still cancels the request, and
  the report carries the reset's origin. A reset restores the remembered arguments and does not
  start a new fetch. Nor the restart an unmount noted (`shouldFetchOnMount`, which `applyReset` clears
  and `unmountPod` sets before the cancel functions run): a `useAsyncPod` pane that is reset while
  `<Activity>` hides it comes back idle, with or without `initialArgs` (2026-11-29). A cancel function that fetches while it is told of a reset starts nothing
  (`isResetting`), and neither does anything on the pod of a component that has unmounted
  (`isUnmounted`). Such a call is ignored whole (`isIgnored`): its arguments are not remembered
  either, so the next real request, and the one a component starts when it mounts again,
  repeat the arguments from before.
- A listener of `isLoading` that cancels or replaces the request that is starting keeps its
  fetcher from being called (`beginRequest` looks at `requestInFlight` again after the report).
- The steps nobody called (a request starts, it settles) are committed through `commitStep`: a
  listener that throws is reported (`reportUncaughtError`) and the request goes on. `.cancel()`
  still throws to its caller. It is one launch (2026-11-29), so the first error is the one thrown: a
  cancel function's wins over that of a listener of the idle state, as in the flush.
- **A step is reported inside the launch that writes it** (`commitState`), before any listener
  runs: a listener of `isLoading` that replaces or cancels the request is then reported after
  the step it reacted to, which carries its own arguments and its own state.
- **What a cancel function did while its request was replaced decides whether the replacing
  call still sends** (`startsAndResets` in `startRequest`, one counter since 2026-11-29, moved
  by `beginRequest` and `applyReset`): a request it began, also one it cancelled at once, or a
  reset. A cancel function that resets the pod while its request is replaced ends the replacing
  call too: the new request is not sent and its promise
  resolves. The reset is applied there also when it was made inside a launch that is still open.
- A cancel function runs untracked, and one registered with a request that was already
  replaced (`request.cancelReason`) is called at once.
- **A cancel function may throw, or start a request.** `.cancel()` writes `isLoading: false` in
  `finally`, unless a cancel function started the next request, which is then the one in flight.
  A cancel function that fetches while its request is being replaced wins over the replacing
  request, which gives way (its promise resolves): the fetcher is called once for it.
- **What the fetcher returned is taken up in one place, untracked** (`callFetcher`, 2026-11-29):
  `then` is read once and called directly, and the first answer counts. A fetcher that throws,
  or a `then` that throws as it is read or called, fails the request like a rejection, a moment
  later (it escaped `.fetch()` and left `isLoading` true for good, found by an outside audit). A value that is
  no thenable is a success. A pod read by the fetcher or by a `then` getter is not a dependency
  of whoever called `.fetch()`. A native promise pays no extra microtask.
- A rejection with `undefined` is stored as an `Error` (`the request was rejected without a
  reason`), so `error !== undefined` always means the last request failed. `onCancel()` given
  anything but a function throws where it is called.
- `createAsyncPod` / `createReducerPod` are the internal factories behind `asyncPod()` /
  `reducerPod()` and the hooks `useAsyncPod()` / `useReducerPod()`. A hook passes its own
  name, which makes the pod component-scoped (`restorable: false`), names it in DevTools, and, for
  async pods, moves the first fetch from creation to mount. Both hooks call the fetcher / reducer
  of the latest render.

## DevTools instrumentation (`src/instrumentation.ts`)
- Anything created with `{ identify }` reports to Redux DevTools automatically once
  `rocketStateReduxDevTools.enable()` has been called. Unlabelled pods / satellites / listeners /
  hooks are never reported. With the bridge disabled each emit is a single comparison.
- **Reporting is never seen by the app** (2026-11-29). The bridge's listener runs under
  `runUntracked`: resolving names, serialising for the sender and the extension's `send`, a
  `toJSON()` of the app included, add no dependency to the satellite that happens to be running
  (a diagnostic `toJSON()` that read a pod made a satellite send its request twice). And the
  bridge works nothing out: a trigger is named only when its `version` has already moved, never
  after a `refresh()` of its own (a computed pod nobody read any more was recomputed, and
  reported, only because a debugger was on). A `toJSON()` that writes a pod is not prevented.
- The action type names the API that created the thing: `pod/`, `computedPod/`, `usePod/`,
  `refPod/`, `useRefPod/`, `useSyncedPod/`, `reducerPod/`, `asyncPod/`, `satellite/`, `useSatellite/`, `liftoff/`, `onChange/`,
  `usePodValue/`, `Satellite/`. A hook says so by passing the engine a label made with `labelFromHook`
  (an object instead of a string); the engine never looks inside a label.
- Every reaction reports what triggered it. The engine only hands over the reaction's dependency
  map from before the run (`ReactionCause`); turning that into names such as `Cart.items` happens in
  `src/devtools/resolveEvent.ts`, never in the core. A position in a list is written `[0]`
  (`Cart.items[0].name`) and a name that cannot follow a dot `["eu.west"]` (JSON's quoting,
  2026-11-29), as code writes them and as the MCP server writes the path of a change
  (`src/mcp/changes.ts`): both use `pathStep` in `src/mcp/wire.ts`, so the two stay one spelling,
  since one MCP event carries both, and `get_state` reads that spelling back to the value it
  names (`splitPath` in `src/mcp/paths.ts`, which still reads the old dotted spelling). An entry
  of a `Map` is written as code reads it, `Users.get("u1").name`, its `size` and `has(key)` as
  `Users.size` and `Users.has("u1")`, with the key in JSON's spelling (`entryStep` in
  `src/mcp/wire.ts`, which the bridge reaches through `collectionHooks.entryPathStep`, set by
  `enableMapsAndSets()`, and the server calls itself); a key no text names stops the path at the
  `Map` (2026-12-04, see "The pod of a `Map` or a `Set`"). `pathStep(key, parentValue,
  pathAfter)` writes a step in front of the path that follows it. A path
  begins with the label of its root pod, quoted (`["Catalog.preview"]`) only when the label holds
  a `.` or a `[` or is empty (`labelInPath`, used by the bridge and the server): `Catalog.preview`
  is always the field `preview` of the pod `Catalog`. `get_state` reads a quoted first step as
  that label, a bare path's label up to its first `.` or `[`, and only when no pod has that
  label the longest label that fits (the spelling of before 2026-11-29). The listener receives plain arguments, not an
  object, because property names would cost bytes in the size-limited core.
- An extension that throws (from `connect`, `send` or `disconnect`) is treated as one that is not
  there: reporting never fails a write, `enable()` or `disable()`. The state tree is copied per
  report only while an extension is connected (its time travel needs an object per action).
- `pnpm size` measures each entry on its own, where the bundler can prove the listener is never set
  and removes the reporting calls. The `core + devtools` entry in `.size-limit.json` is the honest
  number for an app that enables the bridge. (`devtools alone` now includes the engine modules the
  bridge reads, `satellite` and `tracking`, which a real app already has from the core.) Both
  limits went up by 0.7 kB on 2026-11-25 for the MCP sender (`devtools alone` 2.2 kB,
  `core + devtools` 5.3 kB): it is development-only code.
  (`core + devtools` is 5.45 kB since 2026-11-26, with the core, and `devtools alone` 2.25 kB:
  21 bytes for writing a position in a list as `[0]`. From 2026-11-27 they were 6.1 and 2.7 kB
  (6.75 and 2.8 kB since 2026-11-28, with the core; 7.45 and 3.35 kB after later fixes that day,
  where `devtools alone` took in the launch code that an app has from the core, and 7.5 and
  3.1 kB after the next ones, where it let go of it again; 7.95 and 3.25 kB after the fixes of
  2026-11-29, and 7.1 and 3.25 kB since
  2026-11-30, when persistence left `pod()`'s reach, see "Bundle-size rule of thumb"; 7.2 and 3.3 kB
  since 2026-12-01, with the core; 7.25 and 3.3 kB from 2026-12-04, 7.3 and 3.4 kB from
  2026-12-05, for `broadcast()`, and 8.0 and 4.1 kB since 2026-12-11, for redaction and the
  values JSON writes as `{}`, below):
  the sender keeps JSON text, greets the server, waits out a failed request and leaves names out.)
- **`broadcast(name, payload?, origin?)`** (2026-12-05: an event that is tied to nothing else
  the library has, fired from a handler, an effect, a callback; imported from
  `rocket-state/devtools`). It is `src/devtools/broadcast.ts`, a module that
  reaches nothing of the bridge, and is one call: `emitInstrumentationEvent('broadcast', name,
  origin, undefined, payload)`. So while the bridge is off a broadcast is that call and one
  comparison: nothing is read, kept or reported later. The payload goes in the `action` slot (the
  caller's own object, like a reducer's action: not handed out, so the freeze check leaves it
  alone) and the origin in the `cause` slot, the one other slot the core passes on untouched (in
  `value`, `handOut()` would let go of the engine's copies at every broadcast). The core did not
  change. The bridge sorts the arguments out (`resolveInstrumentationEvent`, its first branch): an
  `Origin` in the last place is the origin, as `takeOrigin` rules for writes
  (`broadcast('saved', origin('Editor'))` has no payload); without one, `describeOrigin` of the
  active origin, as for a write (a labelled satellite, a labelled listener or liftoff, the
  `launchPods(..., origin())` it is called in; in an async fetcher, the launch `.fetch()` was
  called in, and not the origin given to `.fetch()`, as for a write the fetcher makes). A name
  that is no string reports nothing: `null` would have thrown in `readLabelText`, a symbol in the
  action type, a `bigint` in the sender's `JSON.stringify`. Redux DevTools gets
  `broadcast/<name>` (`[origin] <origin>` after it), `payload` the payload (no key without one, or
  for `undefined`), and the state tree as it was. The server gets an event with `source:
  'broadcast'`, the payload as `action` (`list_events` shows an action, two levels deep, and a
  value only in `get_event`; `findChanges` runs only for `carriesState`, which is `false` for it;
  three levels of an action since 2026-12-11, see "The MCP server").
  Called in render, it reports once per render, a render React throws away and `<StrictMode>`'s
  second one included. Measured (gzip): `devtools alone` 3,275 -> 3,353 and `core + devtools`
  7,221 -> 7,276 bytes, every other row to the byte as it was; one call adds 38 bytes to an app
  of the core, and an app that only calls it is 230 bytes. `tests/dist/broadcastStripped.mjs`
  bundles an app that calls it everywhere and enables the bridge behind `NODE_ENV` with esbuild
  (which keeps the calls), Rollup and Rolldown (which drop them with the core's hook, whose
  listener is never set) and finds none of the bridge. Tried and not kept: the branch as a
  function of its own (20 bytes of `core + devtools`); the payload and origin sorted out in
  `broadcast()` itself (12 bytes fewer in `core + devtools` and 2 in `devtools alone`, both still
  over their limits, and an `instanceof` while the bridge is off).

## The MCP server (`src/devtools/mcpSender.ts`, `src/mcp/`)
- `enable({ mcp })` reports to `npx rocket-state mcp` whether or not the browser extension exists
  (`isReporting` in `src/devtools/reduxDevTools.ts`): a browser an LLM drives and React Native have
  none. The sender never throws into a write: reports are queued, leave in a microtask as one
  request per turn, one request at a time, and a request that fails only sets `sendsState`.
- **A request is put together when the one before it has ended** (`deliverQueuedEvents`), not
  when it is planned: only then is it known whether that one arrived, and so whether this one
  carries the whole state. (Put together earlier, the request behind one that failed left
  without it.)
- **Each value is turned into JSON once, when it is reported** (`toSafeJson`), and the sender
  keeps text: the events that wait, and the state by label. One value that cannot be read (a
  getter that throws, a revoked `Proxy`) is then one tag, `{ __type: 'Unserializable' }`, and
  not a session that goes silent; and the whole state is never serialised again when it is
  sent. A batch is put together from those texts (`withField`).
- The sender greets the server when it is created (a batch with no event and the state), so a
  reload that has written nothing does not leave the session before it on show. `disable()`
  stops it (`stopSending()`): nothing that waited is sent. After a request that did not arrive, the
  next is made a second later (two after a second failure), with at most the newest hundred
  reports: a browser prints every failed request. The hundred hold from the moment the
  request failed (`sendsState && hasGreeted`), what was reported while it was on its way
  included (`requestFailed` cuts the queue), not only once the retry is planned: one launch
  made in between sent all of its reports. The server answers `409`
  (`STATE_WANTED_STATUS`) to a session that takes it over without its state, and the sender
  sends the state at once.
- **Who may report** (`mayReport` in `src/mcp/httpServer.ts`): a request without an `Origin` (a
  program), a page under development (`isDevelopmentOrigin`: `localhost`, `*.localhost`,
  `*.test`, loopback and private-network addresses), or an origin given with `--allow-origin`.
  Until 2026-11-27 any page could, which let a page of another site write what a model reads
  as the app's state. A refused origin is logged once and listed by `status`.
- **The wire (`src/mcp/wire.ts`) is the contract between two builds.** The sender is built with
  shortened property names and the server without, so a property of `WireBatch`, `WireSession` or
  `WireEvent` must never be on `INTERNAL_PROPERTY_NAMES`: `tests/dist/shortNames.mjs` reads that
  file, `tests/dist/mcpCli.mjs` runs the built library against the built command, and
  `pnpm test:shortnames` leaves `src/mcp/` and `tests/mcp.*` unshortened for the same reason.
- **A pod that holds `undefined` is written `{ __type: 'Undefined' }`**, in its report and in
  the whole state alike (`valueJson ??= UNDEFINED` in the sender, 2026-11-28): the report
  used to leave the value out and the whole state said `null`, so a recovery turned one
  into the other. Inside objects and lists JSON's own rule holds on both paths. A report
  that carries no value (a satellite's run) still has no `value`. `get_event` cuts an
  action at the `depth` asked for, as it cuts the value; a list of events shows three levels
  (`LIST_DEPTH`, two until 2026-12-11: `meta.arg` of a Redux Toolkit request lost its fields).
- **On the wire, an object with a `__type` is a tag** (2026-11-29): an object of the app's own
  that has one is written under the tag `Object`, as `persist` writes it (`toWireJson`), so
  `{ __type: 'Undefined' }` that the app imported is told from a pod that holds `undefined`.
  `findChanges` and `boundValue` treat a tag as one value (`isTag` in `src/mcp/changes.ts`), but
  for two `Map` tags whose keys text names, which `findChanges` compares entry by entry
  (`Users.get("u1").name`, 2026-12-04), and `readPath` takes `.get(key)`, `.has(key)` and
  `.size` in a `Map` or a `Set` tag.
- **`only` / `except` match a label or an origin whole**, never by prefix (`Catalog.preview` may
  be a pod of its own); a trigger is left out by the label of its root pod, which
  `resolveEvent.ts` notes per list of triggers (`triggerLabels`, a `WeakMap`).
- **A batch that carries the whole state also carries `stateBefore`**: for each pod its events
  report that was reported before, the value it held before the first of them. The server sets
  those values before it stores the batch's events, so a change made in reports that never
  arrived is shown by no event (`notHeld` says events are missing). Reports cut beyond the
  hundred are the one gap left.
- Values are made safe for JSON in the app (`toWireJson`): `{ __type, value }` for what JSON
  cannot hold, the form `persist` uses, told with `kindOf` (a `Map` of another realm is one).
  Nothing a pod holds may make it throw.
- **Objects JSON writes wrongly get tags of their own** (2026-12-11, `writeObject` in
  `src/devtools/wireObjects.ts`). JSON wrote a `FormData`, a `URLSearchParams`, a `File`, a DOM
  node and a promise as `{}`, which reads as an empty value, and a React element as far too
  much: its `_owner` is the component tree in development, and its props are the app's data.
  Now a React element is `ReactElement` (`<li key="3" />`, its type and key only), a DOM node
  `DOMNode` (`DIV#cart-badge`), a `URLSearchParams` its text, a `File` or `Blob` its name, size
  and type (the content is never read), a promise its `status`, `value` and `reason` where
  React's `use()` or Valtio 1 wrote them, and a `FormData` its fields, as an object (so each is a
  path, and redacted by its name), a name sent twice as a list and React's `$ACTION_` fields left
  out. Each is recognised by what `kindOf` says it is or by the fields it has (`$$typeof` with
  `props`, `nodeType` with `nodeName`, React Native's `FormData` by `_parts` and `getParts`),
  never with `instanceof` or a global: React Native and Node have no DOM, and a value may come
  from another realm. A plain object of the app's pays two reads for it.
- **Redaction is applied in the app, as a value is written** (2026-12-11,
  `src/devtools/redaction.ts`, asked by `toWireJson`'s replacer for every key). The value under
  a key that `redact` matches is written `{ __type: 'Redacted' }` and not walked. In the app,
  because then the server never holds what it must not show, and no way out is missed: the
  report, its action, a `broadcast()` payload, the whole state sent again and `stateBefore` are
  all written by the one function. The list is one `RegExp`, made once per sender (a string
  found anywhere in a key, `_` and `-` matching either or none; a `RegExp` by its source, so
  that a `g` flag cannot make `test` remember where it stopped; case never counts). The default,
  `defaultRedactedKeys`, is kept small so that it hides no ordinary state (`session`, `user`,
  `key`, `id` and `auth` are not on it; `/token$/` takes `accessToken` and leaves `maxTokens`
  and a design system's `tokens`); a list given as `redact` replaces it, and `false` sends
  everything. It also names a payment card's number and security code (`'card_number'`, `'cvc'`,
  `'cvv'`, added the same day after a store's `cardNumber` and `cvc` were sent while its
  `accessToken` was kept): no ordinary word holds one of the three, so `card`, `cardholder`, a
  card's brand and its last four digits are still shown. `pan` is not on it (how far a map
  was moved), nor `security_code` (8 bytes more in every row that carries the list). The three
  cost 13 to 15 bytes: `devtools alone` 4,061 -> 4,075, `core + devtools` 7,980 -> 7,995 and the
  adapters' switch 3,591 -> 3,604, whose limit was raised for it (3.65 kB). An entry of a `Map` is redacted by its key, a position in a list never; labels,
  paths and names of events are never. Two redacted values are the same tag, so a change
  between them is no change. It is a guard by name: a secret under another name or inside a
  string is sent. The Redux DevTools extension is not redacted: it is the developer's own
  browser. Measured (gzip, 2026-12-11): `devtools alone` 3,361 -> 4,061 and `core + devtools`
  7,292 -> 7,980 bytes, with the values above and the fields a report may carry (`ended`,
  `error`, `sameObject`); redaction alone is about 260 of them. Every row without the sender is
  what it was, and the limits of the two rows were raised for it (4.1 and 8.0 kB).
- A session is one `enable()`. A batch with another session id empties the `EventStore`,
  except one of a session the server has seen replaced that carries no state (2026-11-28):
  that batch is held and answered `409` (per session, at most ten batches, for the sessions
  still remembered as replaced: two that come back at once lose nothing), and stored only when
  the same session then sends its state, which only a sender that still runs does (a second tab reporting in turn). A
  request of a session that was disabled since, still on its way when the next one began,
  therefore changes nothing. The server remembers the last hundred replaced session ids;
  a session it has never seen takes over at once, as before. (One gap is left: a late
  request that does carry state, a greeting, shows the old session until the current one
  writes again. The sender does not abort a request on `stopSending()`: about 35 bytes, and no
  help once a proxy has the request.) The app
  counts its reports from 1 and the server goes on counting where the session before stopped
  (`idsBefore`), and a server starts from a number drawn at random out of 2^36 (sessions are
  numbered from it, events from a thousand times it), so no two events share an `id`, in one
  run of the server or across restarts (a start out of 899 met itself within nine restarts;
  one taken from the clock, for a day, met itself when the clock was set back), and a gap is still
  an event that never arrived; `id` stays a number (the home page's replay shows it as one). A cursor is
  `<session number>-<event id>`, and one of a session that is over means "before everything";
  another server counts from other numbers, so a cursor kept from before a
  restart is such a cursor too. An address is written with `hostInUrl` (`src/mcp/wire.ts`): an
  IPv6 host goes in brackets, in the sender and in the server.
- The server keeps the last `lru` events and always the latest value of every label. What
  an event changed is worked out on arrival (`findChanges`), and everything a tool returns is cut
  to size (`boundValue`): a tool result must never be as large as the state.
- **Every result has a total budget** (2026-12-11, `src/mcp/budget.ts`): `maxChars`, 24,000
  characters by default and 60,000 at most, measured as the text the client is sent. Cutting
  each level is not enough: twenty items of forty keys, four levels deep, are a million values,
  and nine stores side by side nine times that. Claude Code saves a text result to a file
  instead of showing it once it is longer than 25,000 tokens or than 50,000 characters, and
  JSON runs at about three characters a token: the default is a third of the tokens. The most a
  caller may ask for is above the characters, which was missed at first (the comment spoke of
  the tokens alone, and a result asked for with `maxChars: 60000` came back as a file). So the
  four tools that take `maxChars` declare `_meta["anthropic/maxResultSizeChars"]`
  (`LARGEST_RESULT` in `toolDefinitions.ts`, the value of `LARGEST_MOST_CHARACTERS`), which
  Claude Code takes in place of both limits, up to 500,000; `_meta` is a field of a tool in the
  protocol, and a client that does not know the key ignores it. Declared and not capped at
  50,000: a part too large for the default is what a caller raises `maxChars` for. A
  result that does not fit is made again one level shallower until it does (`fitDepth`), and
  says the depth it used (`depthUsed`, `shallower`). A whole state stops at two levels and then
  becomes an outline (`stateOutline.ts`: each label's source, kind, size and first twenty keys),
  because below two levels it names nothing to choose a path from, and the outline names every
  label's source. A page of events goes down to one level, then keeps the events that fit and
  says how many it cut; its cursor goes on from the last one shown. `get_state` takes `paths`,
  so that the parts an outline points to are read in one call, and `find_in_state` searches
  every label at once (at most 200,000 values, a pattern on the first 10,000 characters of a
  string) instead of an agent paging through nine stores.
- **Lists are compared by item once an item moved, and written by index** (2026-12-11,
  `src/mcp/listChanges.ts`). By position, one item inserted at the front of a hundred reads as
  a hundred changes that hide the one that happened. A list whose items can be told apart
  (primitives by their value, objects by an `id` or a `key` that every item has and no two
  share) is lined up by them as soon as an item both versions hold has moved: an item added is
  one change with `inserted` at its position now, one taken out one change with `removed` at
  its position before, an item that changed is compared at its position now, and a new order is
  one change with `reordered` at the list's path, `before` and `after` the identities in each
  order. The paths stay positions (`Todos[0]`), because a path must read back through
  `get_state` to the value it names, as code writes it; an `id` is no step of the app's state. A
  list nothing tells apart, or whose kept items are all where they were, is compared by
  position as before.
- **A store's report that changed nothing is counted, not stored** (2026-12-11, `saysNothing`
  in `eventStore.ts`): a report of an adapter that names no action and no origin, after its
  label's first. A component that reports an object it makes anew on every render, or a memo
  Fast Refresh runs again, filled the buffer of `lru` events and woke `wait_for_event` with
  nothing. They are counted (`unchangedReportsNotStored`, and per label since its last change,
  `unchangedRepeats`), because many of them are the bug an agent is looking for: an unstable
  memo or dependency. Their ids are kept (`leftOutIds`) so that `notHeld` does not count them as
  lost. A report with `sameObject` is no repeat to warn of. A pod's report is always stored: a
  pod reports a write, and a write that changed nothing is worth seeing.
- **A label ends** (2026-12-11, `ended: true` on the wire, `src/mcp/labels.ts`). An adapter
  whose report is stopped (the function a `report...()` returned, a component that unmounts)
  sends one event with no value. The server takes the label out of the state and keeps its
  `LabelRecord` with `endedAtEventId`, so `status` says it ended and `get_state` answers a path
  of it with `ended`, not with "nothing at": the state of an unmounted component stayed on show
  as current, and a label that vanished read as a wrong path. A later report makes it live
  again. The sender keeps the last JSON of every label and sends it all again after a request
  that failed or a `409`, ended labels included (its last event changes nothing the app
  keeps), so `receive` leaves out every label the server has as ended when it takes the whole
  state. `status` also lists every label with its source, its event count and how long since
  it changed, and warns when two sources report under one label: they overwrite each other.
- **Events with `error` change no state** (2026-12-11). Something threw: `"<name>: <message>"`,
  never the stack or the error itself (an HTTP client's error holds the request's headers). The
  event of a store's action that threw (a Redux reducer) carries the action and no value; one of
  the source `error` (`reportErrors()` of `rocket-state/adapters`, a MobX reaction) belongs to
  no label, and its `identify` is the kind (`uncaught`, `unhandled rejection`, `mobx
  reaction`). `EventStore.store()` takes neither as a report of state: the action that failed left the
  state as it was, and a missing value taken as the state would have emptied the label.
  `status` counts them and names the latest, and `error: true` filters them, because an agent
  learns that something threw only if something tells it: it cannot read a phone's console.
- **`changedInPlace`** (2026-12-11): the Redux adapter sends `sameObject` when the state after an
  action is the very object it was before (or holds the same top-level values); the server
  marks the event when its content changed all the same, and `get_event` says what that means.
  The store's subscribers compare the object and were not told: the bug behind a screen that did
  not move, which only the server, holding the content before and after, can see.
- **A page says what it did not get.** The app numbers its reports one after another, so every
  number between the cursor and the end of a page is held, was let go of (`lru`), or never
  arrived: `notHeld` on `list_events` and `wait_for_event` counts the last two together
  (`EventStore.countNotHeld`), also for a gap between two events it returns, on the page
  whose range the gap falls in. `hasMore` is given only when an event the query would take
  follows the page (`hasEventsAfter`), not whenever the page is full.
- **The protocol is written by hand (`src/mcp/protocol.ts`), for two generations of clients:**
  those that open with `initialize` (revisions up to 2025-11-25) and those that put their
  revision in `params._meta` of every request and call `server/discover` (2026-07-28). Which one
  a request belongs to is read from the request. Before changing it, read the current
  specification at modelcontextprotocol.io: it changed shape between those two revisions.
- **A `notifications/cancelled` ends a request of its own client only** (2026-11-29): `stdio`, or
  the `Mcp-Session-Id` the server gives a handshake client in its `initialize` answer (the
  server asks nothing of the id and accepts an unknown one). A request it cannot attribute (no
  session id, or the 2026-07-28 revision, which has no sessions and cancels by closing the
  connection) cannot be cancelled by notification: two clients may both wait on request 1.
- The app sends to `127.0.0.1` and the server listens there (`DEFAULT_MCP_HOST` in
  `src/mcp/wire.ts`, which the server's default is taken from). Not the name `localhost`: where
  that means `::1` first, reports would be lost without a word.
- One port carries both directions: `POST /events` (from the origins `mayReport` allows),
  `POST /mcp` (refused for a page of another site: what it returns is the app's state),
  `/health` and `/shutdown`, by which a newer server takes the port over from an older one of
  ours. Standard output carries protocol messages only; the server speaks on standard error.
- Six tools only read. (`start_server` and `stop_server` run one at a time, `lastControlCall` in
  `protocol.ts`: two starts in one write made the second take the port over from the first,
  which was itself, and the process ended. One that was cancelled, or whose connection closed,
  before its turn came does nothing; one that has begun finishes, with its answer left out.) Two more, `start_server` and `stop_server` (added on 2026-11-26),
  turn the server's own listening on and off through `ServerControl`
  (`src/mcp/serverControl.ts`, provided by `command.ts`); `status` says which it is. "Running"
  means listening on the port: the process a client started keeps answering on its standard
  input and output while stopped, which is how it can be started again, and a `--no-stdio`
  server that is stopped ends for good. A listener is closed a moment after `stop_server`
  answers, because the call may have come over that listener. No tool writes the app's state;
  do not add one that does without a maintainer's decision.
- **A tool refuses an argument it does not take** (2026-12-11, `refuseUnknownArguments` in
  `src/mcp/toolArguments.ts`), and names those it does; every schema says
  `additionalProperties: false`, and the schema is the list `callTool` checks against. Ignored,
  an unknown argument did worse than fail: `list_events({ cursor })`, `cursor` being a field of
  every result, returned the whole session with no word that the cursor was not read. `cursor`
  is now taken as `since` (both, and different: refused).
- **The loop is two calls** (2026-12-11): `status` carries a cursor that marks now, and
  `wait_for_event` returns the events, with `detail: "changes"` each change's values before and
  after, so `get_state`, `wait_for_event`, `list_events` and `get_event` became `status` and
  `wait_for_event`; every call is a turn and tokens of the agent's. `settleMs` keeps the wait
  open until that long passes with no event (within 30 s, and twenty events), because a click
  often makes a write, then a request, then its answer. `list_events` and `wait_for_event` take
  the same filters (`src/mcp/eventFilters.ts`: `source`, `label`, `path`, `action`, `error`, and
  `except` for the same, negated), so that an agent waits for exactly the event it expects
  (`action: 'fulfilled'`) and leaves out what is noisy. On a timeout `notMatching` counts what
  the filters left out: "nothing matched" is told from "nothing happened". `EVENT_SOURCES` must
  hold every source an adapter reports, which `tests/mcp.filters.test.ts` checks
  (`source: 'xstate'` was refused until it did).

## Adapters: the state of another library (`src/adapters/`)
- **What they are** (2026-12-10; eleven libraries since 2026-12-11). An app may keep its state
  in Redux, Zustand, MobX, Valtio, Jotai, Recoil, Legend-State, XState, TanStack Query or
  React's own hooks and still have the MCP server show it. Each library has an entry of its own
  (`rocket-state/adapters/<library>`); `rocket-state/adapters` is the switch of an app that has
  no pods (`rocketStateMcp`), its `broadcast()`, `reportStore()` for any store with a
  `subscribe` and a `getSnapshot`, and `reportErrors()`. Nothing here reaches the engine:
  `tests/dist/adaptersStripped.mjs` bundles every adapter and finds no pod, no satellite, no
  tracking and none of the bridge, and nothing at all of the package in a production build of an
  app of each adapter written as its pages show it, the session and the report behind
  `process.env.NODE_ENV`. React's hooks are the exception: the app calls them in production too,
  with no label, so their own code and the report they go through stay (no sender), and each
  hands React's hook back at once.
- **One session per program**, whoever starts it. The server shows one session at a time (a
  batch with another session id empties its store), so the bridge and the adapters must never
  run two. `src/devtools/mcpSender.ts` therefore holds the report function of the session that
  is on (`readActiveSession()`), and imports nothing of the bridge: `triggerLabels` moved into
  it from `resolveEvent.ts`, which was its one import from the engine's side. So: an app with
  pods calls `rocketStateReduxDevTools.enable({ mcp })` and its adapters report to that session;
  an app without pods calls `rocketStateMcp.enable()`; `rocketStateMcp.enable()` while a session
  is on joins it (its options are not used), and that session ends when whoever started it
  ends it; the bridge's `enable({ mcp })` replaces a session the switch started. An adapter
  never asks which of the two it is.
- **Every session is announced as it starts** (`listenForSessionStart`, one listener, set by
  `src/adapters/sessions.ts` as the first store is connected or the switch is turned on).
  `createMcpSender` calls it with the new session's report and stop functions before that
  session is the one that is on. The listener ends the session the new one replaces, if the
  switch started that one, and tells the new one what every live report holds (`liveReports`,
  the map itself, so that a store connected while another is read is told too): the server
  of a new session knows nothing, and a store may not change for a long time. As first written
  there was no announcement (it was thought to be bytes of the bridge), and a session the
  bridge started heard of the stores only when one of them next reported: a MobX observable,
  which is not watched while no session is on, then never reported at all, and the stores of a
  session the bridge replaced were gone from the server until they changed. An app with no
  adapter sets no listener, and nothing then refers to a sender after it is stopped (a stop
  function kept in this module held the JSON of every pod of the last session until the next).
- **The session is kept as a function, not as the sender.** `reportToServer` and `stopSending`
  are on `INTERNAL_PROPERTY_NAMES`, and esbuild hands out the short names by how often each long
  one is used in the build. With the sender kept as an object, the adapters' three more uses of
  those two names gave other names other lengths: the `react` row went from 11,893 to 11,904
  bytes, over its limit, with no line of `src/react/` changed. Kept as closures the names are
  used as often as before, and the built React entry differs from the one before by one import
  line. For the same reason **no name on that list may be the name of a property in
  `src/adapters/`**, in code or in types (`tests/adapters.names.test.ts` walks the syntax tree of
  every file): it would also be shortened where an adapter reads another library's object
  (`store.getSnapshot`). A property of that name is read with a string in brackets, which the
  build leaves alone.
- **What the bridge pays:** `core + devtools` 7,278 -> 7,292 bytes and `devtools alone`
  3,353 -> 3,361 (limits 7,300 and 3,400, not raised for it; they were raised the day after, for
  redaction, see "DevTools instrumentation"), the tag of a promise below included.
- **A promise is written `{ __type: 'Promise' }`** (2026-12-10, `toWireJson`), for a pod and
  for a store alike. As an object it was `{}`, which reads as an empty value: Valtio 2 and
  Legend-State keep a pending promise in the state as it is. `tagValue()` leaves `value` out
  for it, as for `Circular`. Fields something wrote on the promise (React's `use()` writes
  `status` and `value`) are not shown: tagging only a bare promise, or keeping the fields as
  the tag's value, each put `core + devtools` over its limit (7,301 to 7,307).
  (Since 2026-12-11 they are, as the tag's value: see "The MCP server".)
- **`values.ts` is a chunk of its own since then.** The sender's `toWireJson` needs `kindOf`,
  and a module two sets of entries share is split out by the build: the engine's entries
  import one chunk more, and the adapters load `values.ts` (helpers only, no state of the
  engine) and nothing else of the core.
- **`reportState(source, identify, readValue, whenLabelIsLive?)`** (`reportedState.ts`) is what
  every adapter is built on. It reports what the state holds as it is connected, when a session
  is on; `reportChange(action?, originName?, sameObject?)` reports what it holds then;
  `reportFailure(error, action?)` says that something the store was asked to do threw; and
  `stopReporting()` ends it. The session writes the value down as JSON at once (`toWireJson`), so
  an adapter may hand over a value its library goes on changing in place. A `readValue` that
  throws is one report that is not made; nothing is thrown into the library.
- **A store is reported as it is connected; a pod at its first write.** That difference is
  kept: a store connected to a session that is on is state the server can show at once.
- **On the wire an adapter's report is an event like any other**, with `source` one of
  `AdapterSource` (`redux`, `zustand`, `mobx`, `valtio`, `jotai`, `recoil`, `legend`, `xstate`,
  `xstateStore`, `tanstackQuery`, `useState`, `useReducer`, `useMemo`, `useActionState`,
  `useOptimistic`, `useReport`, `store`): the server shows it as `redux/Shop`. The server keeps
  its value as state (`isAdapterSource` in `src/mcp/wire.ts`, asked by `eventStore.ts` alone and
  kept apart from `carriesState`, which the bridge asks for every report of a pod and would
  otherwise carry more names). What changed is worked out by the server, as for a pod: an
  adapter never says. The Redux DevTools extension is not told of a store. `EVENT_SOURCES` of the
  server's filters must hold every source (`tests/mcp.filters.test.ts`).
- **A label ends** (2026-12-11). `stopReporting()` of the report that holds its label sends, while
  a session is on, one event with `ended: true` and no value, once; the server takes the label out
  of the state ("The MCP server", "A label ends"). Every adapter's stop goes through it: the
  function a `report...()` returned, `stopReporting()` of a reporter, a component that unmounts,
  a TanStack query the cache removed, a Jotai family member the family removed, a Recoil selector
  nothing computes any more. Before, a stopped report only went quiet, and the state of an
  unmounted component stayed on show as current. A report that does not hold its label sends
  nothing as it stops: the label is another report's.
- **One label shows one thing: the report that connected or changed last** (2026-12-11). The server
  keeps one value per label, whichever library reports it, so two live reports under one label
  overwrite each other. `reportState` keeps one live report per label (`liveReports`): a report
  connected under a label that is live takes it (`'replace'`), and the other goes quiet, neither
  reported nor told to a later session; a quiet report that changes takes the label back
  (`reportChange`), also while no session is on, so that a later session is told of the one in
  use, and moves to the end of the order sessions are told in. As first written the newer report
  took the label for good. React's StrictMode broke that: a store made in a `useState`
  initializer is made twice, and React 19 keeps the first (React 18 the second), so the label
  showed a store nobody used (`tests/helpers/strictModeStores.tsx`). The store in use is the one
  that changes, whichever React kept. In development a warning names the label, once per label,
  for three labels a program, then once that more are not listed (`warnOfTakeOver`): two TanStack
  Query clients under one name share hundreds of labels.
- **The warning is given only while a session is on** (2026-12-11, `takeOverWarning.ts`). As
  first written it was printed as the label was taken, session or not: a test suite that makes a
  store per test, with no session, printed it, of a label nobody is shown. Now a take-over is
  noted (`noteTakeOver`), the note is dropped when a report under the label stops
  (`forgetTakeOver`: the two may be one now, and if two still share it the next to take the label
  is noted again), and the warning is given as a report is made under a noted label
  (`warnOfTakeOver`, called by the report itself): at once while a session is on, and as a
  session that starts later is told what the label holds. All three are empty in a production
  build, and no size row moved.
- **What the shared layer holds is bounded by labels** (2026-12-11). `liveReports` holds one
  report per label; a quiet report is held only by its library's subscription. A store made per
  request, per render or per test, under one label, goes with its subscription when it is thrown
  away, however many are made. For the same reason `reduxReporter()` and `zustandReporter()` hold a
  stopped flag that every store they were given reads, and the one store shown, not a list of the
  stores: `stopReporting()` sets the flag and makes a new one for stores given after, ends the
  label through the store shown, and the others go inert at their next change (Zustand then puts
  back `setState`). A list held every store of a server that made one per request.
- **Numbered labels** (`'number'` of `WhenLabelIsLive`, 2026-12-11) are for what lives several
  times at once by design: the instances of one component (React's hooks), the nodes of two
  `<RecoilRoot>`s, two members of a Jotai family with one name. The first takes the label, the next
  `Row#2`, then the lowest number free; the bare label is free again once its holder stops. No
  warning: nothing is overwritten.
- **`reportStore()` subscribes only once a session is on, and stays subscribed** (2026-12-11). A
  listener can cost the app or change what it does: it mounts a Nanostores store, starts a cold
  observable, makes a computed atom compute. So `subscribe` is called as a session first reads the
  store (at the call, or as one starts), and `getSnapshot` only while one is on. It stays
  subscribed through the end of that session, because no adapter hears a session end: a
  subscription ended with the session could not be made again at the right moment. A library that
  calls its listener as it is added reports nothing for that call (`isListening` is set when
  `subscribe` returns). The two functions are arguments, as `useSyncExternalStore` takes them, and
  not fields of an object: `getSnapshot` is on `INTERNAL_PROPERTY_NAMES`.
- **`isSessionOn()`** is asked wherever reading costs something: MobX (a watcher must read all of
  an observable to hear of its changes), the app's own functions (Redux's sanitizers and
  selectors, Valtio's `select`, `serializeData`, `describeChange`), a TanStack query, Jotai's
  `store.set` wrapper. Every other path only calls `reportChange()`, which costs a lookup while no
  session is on. No adapter is told a session ended: one that watches finds out at the next
  change.
- **Errors travel as events that change no state** (2026-12-11). `reportFailure` sends the label's
  event with `error` (`"<name>: <message>"`, `errorEvents.ts`) and the action, and no value: the
  action that failed left the state as it was, and a missing value taken as the state would have
  emptied the label. An error that belongs to no label is the source `error` (`reportErrorEvent`):
  `reportErrors()` (`error/uncaught`, `error/unhandled rejection`), a MobX reaction,
  `reportRootErrors()` (`error/react caught` and the others). Never the stack nor the error object:
  an HTTP client's error holds the request's headers. An agent learns that something threw only if
  something tells it: it cannot read a phone's console. `reportErrors()` observes and never
  handles: in Node `uncaughtExceptionMonitor`, not `unhandledRejection`, whose listener would keep
  the process alive; in React Native it hands each error on to the handler that was there.
- **`sameObject` / `changedInPlace`** (2026-12-11). A library whose state is replaced, never changed
  in place (Redux), says `sameObject` when the state after an action is the very object it was, or
  holds the same top-level values (`isSameState`: the `combineReducers` of Redux 1 and 2 makes a new
  object for every action). Only the server knows what the state held before, so it decides: content
  that changed all the same is `changedInPlace`, the most common Redux bug, which the store's
  subscribers never saw. `reportReduxStore()` sends such a dispatch while a session is on, even
  when the object is the same, because only the server can tell.
- **An adapter imports its library only when it must.** Redux, Zustand, Jotai, Legend-State,
  XState and TanStack Query are handed the store and are typed structurally: their published types
  need no library installed. MobX, Valtio and Recoil are watched with functions of their own, so
  those three are optional peer dependencies and `external` in `tsup.config.ts`.
- **`broadcast()` of `rocket-state/adapters`** is the one of an app without pods. The one of
  `rocket-state/devtools` goes through the core's instrumentation hook, which lives in the
  engine's chunk; this one hands the event to the session that is on. Its origin is a name, not an
  `Origin`: that class is in the engine's chunk too. A module of its own, as the other is, so an
  app that calls it and turns the session on in development only ships the function and none of
  the sender. `reportErrors()` is a module of its own too, so that an app that does not call it
  ships none of it.
- **The adapters, one by one** (what each reports is in its doc comment; here is why):
  - `redux`: a middleware, `reduxReporter()`, because only a middleware sees the action of
    each change; it goes last in the chain, so that what reaches it is what reaches the
    reducers, and after RTK Query's middleware, which hands some of its actions straight to the
    next one. Its `next` is generic: Redux 5 hands a middleware a `next` that takes anything and
    Redux 4 one that takes actions, and a middleware typed for either is refused by the other.
    `reportReduxStore()` is for a store the app cannot add a middleware to, and has no action.
    The reports are in the order the reducers ran, each with the state its action left
    (`actionOrder.ts`): Redux calls a store's listeners inside `dispatch`, so an action a
    listener dispatches is through the reducers before the dispatch that woke it returns, and
    reporting as each dispatch returned showed the outer action last, changing nothing. The
    reporter has only `getState`, so it places an action by what the state did (a change found
    as another action arrives belongs to the innermost dispatch under way; one found as a
    dispatch returns belongs to that action) and sends the reports as the outermost dispatch
    returns. A dispatch that throws is placed as a failure, once for the innermost dispatch an
    error goes out of, and the very error is rethrown. `replaceReducer()` runs past the
    middleware: its change is reported, with no action, as the next action arrives. The
    quieting options take the Redux DevTools' names (2026-12-11), so one object serves both; an
    action they leave out still moves the reported state forward, without an action, so that the
    server is never stale and no change is put down to an action that did not make it.
    `selectors` are a second label, `<identify> selectors`, run only on a new state object and
    reported when a result changed (`Object.is`): one label would have made every result a path of
    the state, and a selector that throws (Toolkit 2's selector of a slice not injected) is its
    error beside the others.
  - `zustand`: `zustandReporter()` (2026-12-11) is a middleware because only the `set` a write goes
    through carries its name (the third argument, as `devtools` takes it); it goes inside every
    other middleware, where it sees the app's `set` and `store.setState`, and listens before
    `persist` hydrates, so that a change no `set` of its own made while `hasHydrated()` is false is
    the hydration. `reportZustandStore()` is structural, one subscription, and can only time a
    hydration from `onHydrate` to `onFinishHydration`. Both skip a state already reported
    (`Object.is`, as Zustand compares): an app listener that sets state again made the adapter
    hear of the later state twice. `reset` is the very object `getInitialState()` returns: a reset
    that builds a new object is not told from any write.
  - `mobx`: a `Reaction`, not `reaction()`, whose effect MobX runs as an action of its own
    that every spy would show beside the app's. The observable is read (`toJS` inside
    `Reaction.track`) when a session asks what it holds, and not while none is on; at the first
    change after a session ended it lets go of all it read. (As first written it copied the whole
    observable after every change, session or not.) The action of a report is the outermost one
    open in MobX's `spy`, which is a no-op in a production build of MobX. An action is open from
    its start until any spy event at its own batch depth or shallower
    (`_getGlobalState().inBatch`, there since 6.0.0: no public API gives the depth): matching each
    end to the last start went out of step for good when a throw made MobX skip a write's end, and
    every later write carried a stale action. The spy is listened to only while an observable is
    watched for a session. A step of a `flow` is named by its flow, read from the name MobX gives
    it (`load - runid: 3 - yield 1`), with the arguments of its call kept from `init` for the
    latest hundred calls: MobX never says that a call ended. `via` names the app's reactions that
    wrote as the outermost action ended, from the reaction runs open in the spy. MobX catches
    what a reaction throws and only prints it, so `onReactionError` reports it, for as long as the
    spy is listened to. A store that lost its label stays watched while the session is on, so
    that its next change can take the label back. `computeds` is off by default: a reported
    computed value is observed, so MobX keeps it and computes it again after every change.
  - `valtio`: `subscribe` and `snapshot` of `valtio/vanilla`. Valtio is published as ES modules
    and as CommonJS, and Node gives an `import` one and a `require` the other, while an
    `import` of this package is handed its CommonJS build: the adapter watched proxies with a
    Valtio that never made them and reported nothing. So `reportValtioProxyWith()` takes the
    two functions, it is built as `dist/adapters/valtio/withValtio.cjs` (a tsup entry that
    `exports` does not name), and the file Node imports for the adapter imports Valtio as the
    app does and hands it over (`ENTRIES_WITH_A_LIBRARY` in `scripts/write-node-entries.mjs`;
    `tests/dist/packaging.mjs` lets that one `import` differ from the `require`). MobX names a
    `node` condition and Recoil has no `exports`: Node gives each one build either way.
    `snapshot()` is handed a second argument that returns a fulfilled promise's value: Valtio
    1.7.3 to 1.13.2 call it, and without it one pending or rejected promise made the whole
    state unreadable; Valtio 2 ignores it, and keeps a promise as it is, so the adapter attaches a
    handler to each promise it reports and reports again as it settles. The ops a subscriber is
    handed are not read (2026-12-11): the server works out what changed from the values, as for
    every adapter, and the report waits for the end of the turn itself and is made once, however
    often it is called: one event per click, as Valtio tells a component. The snapshot is copied
    member by member inside the report's protection (`stateCopy.ts`): a getter that throws, in
    what `select` returns or in a plain object inside a `ref()`, made the whole value unreadable
    as the session wrote it down. (A getter of the state itself that throws makes Valtio's own
    `snapshot()` throw, and that report is not made.)
  - `jotai`: structural; the labels are the keys of the object of atoms; a subscription mounts
    the atom. What mounting an atom wrote is found by comparing what it holds before and after
    `store.sub`: Jotai tells the listener being added of it from 2.10.3 on, and not before. An
    atom whose `onMount` throws is unmounted again by subscribing the same listener and
    unsubscribing at once. The store's `set` is wrapped (2026-12-11), once per store however many
    calls report it, because a store tells a listener that an atom changed, never which write
    changed it; `useSetAtom` and `useAtom` look `store.set` up at every call, so a component that
    rendered before the wrapper reaches it too. The action is attached only while that call runs
    (`currentWrite`, cleared as it returns), so an `onMount` write, a promise that settles or an
    effect that writes inside the store is never blamed on a write. The wrapper is taken off when
    the last call that reports the store ends, and only if it is still the store's `set`: a
    wrapper another library put on top stays, and this one under it only passes writes on. A
    pending promise is reported as the promise, then as what it settled to
    (`{ promiseRejectedWith }` for a rejection, which would otherwise be told from an `Error`
    value by nothing): the store does not announce that a promise settled. An atom held in a value
    (`splitAtom`) is read through one level deep and subscribed to, because writing it does not
    change the value that holds it. `reportJotaiFamily()` needs a family that lists its members;
    a member made during a render is reported in a microtask, so that it is not mounted while
    React renders.
  - `recoil`: a component inside the `<RecoilRoot>`, on Recoil's transaction observer, which
    copies the root's state at every transaction: development only. Atoms are read with
    `getInfo_UNSTABLE`, which peeks and runs nothing. A selector is never run by the reporter,
    which would run the app's code and start its requests where the app did not; with
    `selectors` (2026-12-11) its value is the one Recoil's cache already has, read after the
    render that follows a transaction, because Recoil computes a selector as a component reads it:
    before that render there is no value for the new state, and none found would read as one
    nothing uses. A selector nothing reads and that has no value now ends its label: what was
    reported would be stale. A loading selector is known from 0.5.0 by the components subscribed
    to what reads it (`useGetRecoilValueInfo_UNSTABLE`; 0.2.0 to 0.4 keep the subscriptions of
    unmounted components). The reports of a reporter whose effect was cleaned up end after the
    turn unless the effect is set up again (`rootReportsLifetime.ts`), so StrictMode's remount is
    no ending. Its tests run on React 18 whatever `react` is installed (Recoil cannot render on
    React 19): the test file has Node resolve `react` for Recoil and React DOM 18 to `react-18`,
    for the length of loading them.
  - `legend-state`: structural, one `onChange` listener, which Legend-State calls once per
    `set()` or `batch()` for a change anywhere inside; `peek()` reads, because a tracked `get()`
    inside a component or an `observe()` would make it depend on everything. `LegendChange`
    declares `value`, which the adapter does not read: without a property both versions have,
    TypeScript's weak-type check refuses every observable of version 2, whose listener is handed
    neither flag. The pending list of `syncState` (2026-12-11) is read a task after each change
    and reported if its text is another: Legend-State fills it after the listeners ran and tells
    nobody. In versions 1 and 2 an observable placed inside another stays the observable itself,
    and the adapter keeps reporting `peek()`: unwrapping it would walk every report and still miss
    every change of the inner one, which the outer one never hears of.
  - `xstate` (2026-12-11): an inspection observer, because only inspection names the event of a
    change and the actor that sent it, and it sees the children too; `subscribe()` would show the
    root's snapshot alone. The tree is built from the snapshots seen in inspection events
    (`snapshotsSeen`), not read from the actors: XState processes a parent's reaction to its child
    inside the child's update, and reading the children then put the child's change under the
    parent's event. A microstep carries an event and a snapshot too, the step of an event under
    way whose final snapshot follows: reporting it showed one event as several. `handles` is read
    from the snapshot's internal list of active state nodes, because `can()` would run the app's
    guards; with an event that changed nothing it tells a guard that refused from no state that
    handles it. An error an action of the root threw puts it in `error` with no snapshot for an
    inspector, so the root's status is read once more a promise after an event it was sent. The
    report never ends when an actor stops: `@xstate/react` stops an actor at unmount and may start
    the same one again. An inspector never throws: XState 5 calls it inside `send()`, unguarded.
    XState Store has `inspect` from 2.2.0; before, and for an atom, the adapter subscribes when a
    session first reads it, since a subscription makes a computed atom compute.
  - `tanstack-query` (2026-12-11): one label per query, `<identify> <queryHash>`, made as a session
    first sees the query and ended as the cache removes it. A query has a life of its own (added,
    observed, garbage-collected), and with one label for the cache every event would send every
    query's data again and every path would begin with a hash; per query, an agent reads and
    filters one query by its label, and its removal is the label's end. The mutations are one
    label, the latest twenty by `mutationId`, without `onMutate`'s context. The cache
    says what happened, never which call of the app made it happen, and says nothing at all of an
    `invalidateQueries` that matched no query: `trackCalls` replaces seven methods of the client,
    as properties of the instance, for as long as the report lasts, and counts what the filters
    match before the call runs, unless counting would run the app's `predicate` or `enabled`. No
    origin is guessed for a fetch: a mount, a focus, an interval and an invalidation look alike
    to the cache. A listener runs inside the library's dispatch, at times inside a render, so
    nothing is thrown into it.
  - `react`: React's hooks with one more, last argument, and `useReport()` for any committed
    value. They report from effects, never from a render, which React may throw away. React says
    nowhere which actions a commit applied, and calls a reducer more than once for one, so every
    call of the reducer is noted in the steps of the render that made it (a `useMemo` whose
    dependency changes after every commit, and after a render that ends at the committed state),
    and a commit lists its own render's steps: one action, or `{ batched }` in order, a hundred at
    most with `actionsNotListed` counting the rest. React 19's StrictMode calls the reducer
    twice in a row, and the second call replaces the first; React 16 and 17 run it once as an
    action is dispatched, and that call opens the steps of the renders that use it. As first
    written the steps were followed back from the committed state by value, which a counter
    or a toggle repeats: a batch was cut short, and a rebased transition named the wrong
    action. The instances of one component are numbered (2026-12-11), and a report whose effect
    is cleaned up ends after the turn unless React sets it up again, so StrictMode's remount
    sends no ending; a hook that unmounted in the commit another connects under its label ends at
    once, so the new one takes the bare label. The origin of a change (2026-12-11) is the
    component React's owner stack (`captureOwnerStack()`, 19.1 and later, development builds)
    names for the element whose handler made the call, read at the call while a session is on:
    React says nowhere who called a setter, and the stack starts at an element only for a call
    from a handler. `useActionState` never wraps the action function: a Server Function passed
    as the action must reach React as it is, for a form a server renders to post before the
    JavaScript loads, and React runs the action of the last commit; the payloads are noted at the
    dispatch function instead, with React's own fields copied onto it. `reportRootErrors()`
    replaces React's default for each kind of error it is given a callback for, so it does what
    React 19.0 to 19.3 do by default (`rootErrorDefaults.ts`), and the console reads as without it.
- **The Recoil and React adapters import React in files of their own**, which
  `tests/dist/packaging.mjs` allows for `adapters/` only: the bindings take React's namespace
  from one module so that an app's bundler makes one namespace object, and that module is in
  the engine's chunk.
- **Sizes** (gzip, 2026-12-11): the switch with `broadcast`, `reportStore` and `reportErrors`
  3,604 bytes (3,591 before the payment keys of `defaultRedactedKeys`, for which its limit went
  from 3.6 to 3.65 kB: no spelling of the three keys, and no place in the list, fitted the 9
  bytes the row had); `redux` 1,473, `zustand` 1,018, `mobx` 1,980, `valtio` 869, `jotai` 2,095,
  `recoil` 1,806, `legend-state` 952, `xstate` 1,974, `react` 2,614, `tanstack-query` 2,468,
  each with what `reportedState.ts` and `sessions.ts` cost every adapter. An app of the switch
  and one adapter is 3.5 kB (`zustand`, `valtio`) to 5.1 kB (`tanstack-query`), in development
  only. (On 2026-12-10, when an adapter reported a store's value and little else, the switch was
  2,017 bytes, `redux` 723, `zustand` 400, `mobx` 841, `valtio` 434, `jotai` 592, `recoil` 800,
  `legend-state` 418 and `react` 1,020: what each library has beyond a value, labels that end,
  redaction and the safe values are the difference. Each row's limit is the next 0.05 kB above
  what it measures.)

## Skills for coding agents (`skills/`, `src/mcp/skillsCommand.ts`)
- `npx rocket-state skills` writes two skills into the project (`.claude/skills/` by default,
  `--dir` for another agent's folder) and offers, y/N, a section for the project's `AGENTS.md`
  that tells every agent to use them (kept between two marker comments, so a later run brings it
  up to date in place; never added without a yes or `--yes`). A begin marker without its end anywhere in
  the file (`readGuide` in `src/mcp/guideSections.ts`) is no section to write over: the file is
  left as it is, and so it is with `--no-agents`. **Every whole section is the command's own**
  (2026-11-29): the first is brought up to date and every later one (a merge leaves two) is
  removed, its lines and the blank lines after it (`withoutSection` in `src/mcp/guideUpdate.ts`),
  and the command says on which lines; a later section stays, and the command says why, when
  without it the line after it would no longer begin a block of the document itself. **A section
  is added after the guide's last byte**, and when the guide ends in a block that a blank line
  does not end, after one line that ends it: a fence's own fence, or an HTML block's own closing
  text (`-->`, `?>`, `>`, `]]>`, the closing tag of `<script>`, `<pre>`, `<style>`,
  `<textarea>`), at the margins of the containers it is in (`MarkdownBlocks.closingLine`). A
  guide reads the same with such a block closed at its end as open to it, which is why this and
  nothing else is added. The result is read back before it is written: one whole section more
  than those it keeps, every marker at the top level, none half-open, or nothing is written. A
  byte order mark before line 1 is not part of the line, and stays in the file. A line ends where
  CommonMark ends one (`splitLines` in `src/mcp/guideLines.ts`, the only place the command
  splits a guide): at a line feed, at a carriage return not followed by one, or at both; a
  form feed and the Unicode line separators are part of the line, and a marker has nothing but
  spaces and tabs around it. Every ending already in the file stays, and what the command
  writes takes the ending of the line it follows (`endingAt`). The guide is
  read after the y/N answer and once more right before it is written (`writeGuide`), and worked
  out again when it changed; only a save between that read and the write is lost. **A marker counts only where the command writes one** (2026-11-28): a line of its own at the
  top level of the document, outside every list item, block quote, code block and HTML
  block, read as CommonMark reads block structure (`MarkdownBlocks` in
  `src/mcp/markdownBlocks.ts`, with `markdownLine.ts` and `markdownBlockStarts.ts`: a stack
  of containers and one open leaf, each rule with its paragraph of the specification; it
  follows commonmark.js where the specification leaves a choice). Both markers of a section
  must be such lines; anywhere else a marker is an example, and the command says on which
  lines it took one for an example. Five reports in a row found a Markdown shape that rules
  about indentation from the left margin did not foresee (CommonMark measures from the
  container a line is in), so the rules were replaced, not added to. **When in doubt it is
  not a section**: missing one adds a second, which the user sees; taking an example for
  one deletes the project's text. What lies between the markers is not checked (a later
  version must accept what an earlier one wrote, and what the user edited). The section is
  written with the file's own line endings. `tests/skills.markers.test.ts` holds a table of
  documents and a seeded random test: every byte the user wrote outside the command's sections
  stays, in order; outside them the command adds at most one line that ends the guide's last
  block, and blank lines. The
  folder goes into the section through a replacement function: `$&` in a folder's name is
  text. An option that takes a value does not take the next option for it
  (`isOptionValue`).
- The skills are files of the package: `skills/rocket-state/SKILL.md` (the rules, the API, the
  mistakes to check for, and links into the docs) and `skills/rocket-state-mcp/SKILL.md` (setting
  the MCP server up and reading what it returns), with `skills/agents-section.md`. `skills` is in
  `files` in `package.json`; the command reads them from beside `dist/`.
- **A skill teaches an agent, so nothing in one may be wrong.** `tests/skills.test.ts`
  type-checks every sample in them against the library's source and checks every
  `https://rocket-state.com/...` link against the docs (page and heading id). Change the API or
  move a doc page and that test says which line of a skill to change.
- `docs/public/llms.txt` is the index of the site for agents (every page with its address and
  description), written by `node docs/scripts/build-llms.mjs` from the sidebar; `pnpm docs:check`
  fails when it is out of date.
- Tried on 2026-11-26 with fresh coding agents, with and without each skill: the MCP skill
  changes nothing about using the tools, which describe themselves; it is kept for what comes before the
  server is connected. The library skill did not lower the mistake count, but its agent never
  opened a type file.

## Origin: where a write came from (`src/origin.ts`, `src/tracking.ts`)
- `origin('CheckoutButton')` returns an instance of the `Origin` class, passed as the **last
  argument** of a write. Its type is told apart from `{ name }` by a public field that exists in
  the types only (`isOrigin`): a private one made the `Origin` of `index.d.ts` and the one of
  `index.d.cts` two types, and a pod of an ES module could not be handed to a CommonJS one. It is an instance, never a plain object, because `push(...items)` and
  `fetch(...args)` must be able to tell it from an item or an argument (`takeOrigin` pops it).
- One module variable, `activeOrigin` in `src/tracking.ts`, says who the writes being made right
  now are attributed to. `beginLaunch(writeOrigin)` sets it (keeping the enclosing one when none is
  given) and returns the one it replaced; `endLaunch(outerOrigin)` puts that back **before** the
  flush, so a reaction woken by a write never inherits the write's origin. Every caller must hand
  `endLaunch` what `beginLaunch` returned.
- `runWithTracking` sets `activeOrigin` to the subscriber it runs. One case apart: a subscriber
  without a label (`identify`) leaves an `Origin` the developer gave standing, so an unlabelled
  satellite created inside `launchPods(..., origin('Open'))` writes, in its first run there, as
  that launch. A labelled one is named itself there too. That is all the core does for
  the automatic origin; it builds no names.
- No emit call carries an origin. The DevTools bridge reads `activeOrigin` (`readActiveOrigin()`)
  when an event arrives (`src/devtools/resolveEvent.ts`): an `Origin` gives its name, a labelled
  `Satellite` gives `satellite/<label>` or `<hook>/<label>`, and the unlabelled satellite that runs
  an `onChange` listener or a `liftoff` callback is remembered under `onChange/<label>` /
  `liftoff/<label>` when its own report passes through. Only reports of state show an origin.
- An async pod captures the origin when `.fetch()` / `.refetch()` is called (given, or active) and
  makes every report of that request inside `launchPods(report, thatOrigin)`.
- An origin covers synchronous code only.

## Reducer pods (`src/reducer/`)
- `dispatch(createAction, origin?)` takes a function and nothing else; anything else throws
  `Rocket State: dispatch() takes a function: dispatch((type) => ({ type: type.NAME }))`. The
  object form `dispatch({ type })` was removed on purpose (a deliberate decision).
- The callback receives one shared `Proxy` whose `get` trap returns the property name, so
  `type.SET` is `'SET'`. The names are limited by the types only (`ActionTypes<Action>`).
- `ExactAction` in `src/types.ts` is what rejects a field the action does not declare; TypeScript
  does not check a callback's result for extra fields by itself. It measures the action against the
  member of the union with the same `type` (`MatchingAction`); a reducer whose actions have any
  string as their type (Redux's `UnknownAction`, so every Redux Toolkit slice reducer) has no such
  member, and its actions are measured against the whole type. `app$.dispatch(() => todoAdded(todo))`
  did not compile before that (2026-11-26).
- **A dispatch is one write.** `reuseUnchangedParts` (`src/reducer/structuralDiff.ts`) returns what
  the reducer returned with every part that did not change replaced by the object the state
  already holds, and `stateNode.hydrate` stores it: a pod is told only when its part is another
  object. **One object of the result is one object of the state, and two are two** (2026-11-28): an object the
  state holds, or has held (`stateObjects`, a `WeakSet` per reducer pod, filled from the first
  state at the first dispatch and with every copy that is stored), is stored as it is wherever
  the reducer puts it; a plain object or list the reducer made is the state's object in that
  place when it is equal in every part, and a copy otherwise; and whatever is stored for it the
  first time it is met is stored in every other place (`storedParts`). So a record the reducer
  shares between two places is shared in the state, whatever those places held, and one that
  contains itself still does. And an object of the state is taken by one object of the result
  only (`takenObjects`, filled when first needed with every object the result holds as it
  is): the second of two equal copies, or an equal copy beside the state's own object, is
  stored as a copy. Stored as the one object, two records the reducer used as two keys of a
  `Map` became one key, and an allocation was lost. (This is the `split` case of an outside test
  suite, which was "by design" the other way at first: two places that held one object and
  are given two equal copies now hold two, and the second place's readers are told once.)
  **Places first, collections after**: every plain object and list is matched by place before
  anything inside a `Map` or a `Set` is looked at (`collectionsToFill`, drained at the end and
  growing while it is), so what is stored does not depend on the order of the fields. **A
  `Map` or a `Set` the language made, with no field of its own, is stored as a copy**: made
  empty and noted before its contents are walked, so a record in it that points back, and
  the collection inside itself, meet the copy. **An instance of a subclass, or a collection
  with fields of its own, is a class instance and is stored as the reducer made it** (a
  copy given the subclass's prototype had methods that threw on a private field, and copying an own field over a getter of the prototype threw). What it holds
  (keys, items, own fields, and what those hold) is pinned by it: noted into `stateObjects`
  at once, so it is stored as it is wherever else the reducer put it, and
  `state.stock.get(state.selected)` finds the record. The walk that met such a collection
  may already have stored one of those records as a copy, so the dispatch is walked once
  more with the pins known; a dispatch without one walks once. The price is that of any class instance: nothing in it is matched against the state,
  so readers of what it holds are told. An object of the state that the result holds anywhere, also inside an
  object of the state the reducer returned as it is, is taken by itself: `takenObjects` is
  filled by walking everything the result holds, once per dispatch and only by a dispatch that
  meets an equal copy (2026-11-29: a draft equal to the record a list or a `Map` still held
  became that record; this was "left on purpose" earlier). A reducer that returns
  unchanged parts as they are (Immer, Redux Toolkit) never meets one and walks nothing; one
  that makes an equal copy of a small part and returns a large one as it is pays a walk of the
  large one (about 0.12 µs per object). Parts are compared with what
  the state holds under the same key also when the shape differs, so the rows a longer list
  still has keep their objects. A list is replaced as a list, so
  a keyed `<Satellite.Each>` moves its rows (leaf writes into positions gave one row another
  row's local state). Shape is compared with `Reflect.ownKeys` and the
  prototype: symbols, empty slots and objects without a prototype are told apart. The state node
  is made directly, so the state may be a function.
- **A reducer may not dispatch** (`isReducing`; it throws `Rocket State: a reducer may not
  dispatch`): the outer reducer's result would be diffed against the state from before the inner
  dispatch. Middleware may. Every middleware is called even when one throws (the first error is
  rethrown after), the dispatch is reported to DevTools before middleware runs, and a middleware
  that returns a function (Redux's `(store) => (next) => (action)`) throws an error that says
  what shape is expected.
- **The reducer rules of 2026-11-29**. **The state never holds an object the
  reducer made**: equal in every part, it is the state's object in its place; otherwise a copy
  (an outside test suite's `reducer-graph-model` checks it; storing a result "as itself" was tried for an
  hour and taken out). **DevTools is reported the state as stored** (`stateNode.peek()`).
  **Middleware is handed** `previousState`, the pod's own value (not to be changed), and a
  `nextState` of its own (`handOnToMiddleware` in `src/reducer/middlewareState.ts`): what the
  reducer returned, with every part the store kept as it was replaced by the store's object. A
  made object stored as the state's object is that object; a `Map` or `Set` is the state's
  copy; a made object none of whose parts is replaced there is the reducer's own object; any
  other is a copy with the replaced parts. So a kept part is the same object in `previousState`
  and `nextState`, a part the reducer made can be changed by a middleware without reaching the
  state or DevTools, and a result that keeps nothing is handed on as the reducer returned it
  (the persisted-reducer recipe's `stored$.set(nextState)` then changes nothing, and storage is
  not written straight after it was read). It is worked out from the diff's own `storedParts`
  and `takenObjects`, after its last walk, and only for a pod with middleware; a result with an
  object that leads back to itself hands middleware the stored state. **The function given to
  `dispatch` runs inside the dispatch's launch, under its origin**: what it writes reaches
  readers with the state; if it throws, its writes stand and nothing is dispatched. **No walk
  over what is kept as it is calls a getter or reads a property by name**: fields are read
  through their descriptors (`readOwnData` in `src/reducer/stateObjects.ts`), a plain object or
  list is told by its prototype alone (`isPlainData`, which does not read `constructor` as
  `isTraversable` does), and a `Map` or a `Set` by what it does (`readCollectionClass`: this
  realm's `instanceof` first, which reads nothing, so a class instance costs no throw; then
  `Map.prototype.has` and `Set.prototype.has` in a `try`, for one of another realm), never by its
  `Symbol.toStringTag`, which may be a getter and may lie. A plain object or list the reducer
  made is data: storing it reads its fields, a getter included, and the state's copy holds what
  was read.
- `dispatch<Created extends Action>(createAction: ActionCreator<Action, Created> &
  ExactAction<Action, Created>)`: the check for a field the action does not have is laid over
  the callback's type, not over its result. A result type that mentions `Created` twice made
  TypeScript widen `'dark'` to `string` before comparing it with the action (2026-11-27).
- The state pod of a reducer pod or an async pod carries its owner's label as `ownerLabel`
  (`PodNodeOptions`), which only the DevTools bridge reads: the pod reports nothing itself, and
  a reaction it wakes is told its name.
- The structural diff notes what it stores for an object before it walks into it (`storedParts`
  in `src/reducer/structuralDiff.ts`): a state that contains itself meets itself there, and
  would otherwise be walked without end.

## Values that contain themselves
- A pod stores, reads and writes a value that contains itself (`loop.self === loop`) like any
  other: child nodes exist only for the paths that were asked for, so nothing walks the loop. A
  write through it copies the path it changes, so the stored copy no longer contains itself.
- `.snapshot()` copies it as a value that contains itself (`cloneDeep` remembers its copies).
  `persist` does not write it, because JSON cannot hold it (a failed write is silent, like any
  other). `tests/selfContaining.test.ts` holds all of this.

## Randomized tests
- `tests/random.model.test.ts` (values, objects, lists and the rule for item pods; computed pods
  that read each other; the fields of a computed pod, each with a reader that must run for its
  own field only), `tests/react.each.random.test.tsx` (a list on screen, twelve variants, three
  of them a computed list) and `tests/collections.random.test.ts` (the pods of a `Map` and a `Set`
  inside an object, with entry pods held across the writes and readers of an entry, a field of an
  entry, `size`, `has`, the keys and the whole value; in a file of its own, because the switch it
  needs is on for a whole test file: `random.model.test.ts` keeps the plain engine with it off)
  and `tests/react.collections.random.test.tsx` (a `Map` and a `Set` on screen in
  `<Satellite.Each>`, ten variants: rows in the model's order, a row whose key stayed is the
  element it was, a row whose entry is the value it was does not render, the parent never does)
  run seeded sequences of writes against a plain model and name the seed and step of a failure.
  A change to `moveNodesWithItems`, the copies of a launch, computed pods, `RowList`, `EntryRows`
  or `collectionKeys.ts` is not done until they pass; add a kind of write to them when a new one
  becomes possible.

## Internal module graph (no cycles at runtime)
`tracking` <- `satellite` <- `node` <- `computed` <- `pod` <- `index`; `node` also uses `proxy`,
`registry`, `values`, `handle`, `instrumentation`, `origin`, and `computed` uses `proxy` (for its
handle) and `values`. `origin` and `reportError` import nothing; `tracking`
and `registry` use `origin` too, and `persist` uses `computed`, `handle`, `node`, `registry`, `tracking` (for `launchPods`), `values` and `reportError`; only `index` imports it (`pod` knows it by a type, `PodPersistence`). `stateRecord` uses `node`,
`tracking` and `values`, and only the React bindings import it; `tracking` imports `computed`
and `node` as types only. `refPod` uses `handle`, `instrumentation`, `node`, `proxy` (the
method table and the shared methods), `tracking` and `values` (`collectionHooks`, where it puts
its handler); only `index` and `react/useRefPod` import it. `devtools/resolveEvent` uses `values`
for `collectionHooks.entryPathStep`; `mcp/paths` (splitting and reading a path) uses `mcp/changes`.
The modules of `src/collections/` (a subpath folder since 2026-12-04): `collections/index` (the
switch, the entry `rocket-state/collections`) uses `collectionValues`, `collectionWrites`,
`collectionTrap`, and the core's `node`, `proxy` and `values`; `collectionTrap` uses
`collectionMembers`, `collectionNodes`, `collectionValues`, `handle`, `proxy` and `tracking`;
`collectionMembers` uses `collectionNodes`, `collectionWrites`, `collectionValues`, `handle`, `origin`
and `proxy`; `collectionWrites` uses `collectionNodes`, `collectionValues`, `node`, `registry` and
`tracking`; `collectionNodes` uses `collectionValues` and `node`; `collectionValues` uses `values`.
Since step C, `collections/index` also uses `collectionPaths`, `collectionPersist`,
`collectionRefTrap` and `computedCollections`; `collectionPaths` uses `collectionValues` and
`mcp/wire`; `collectionPersist` uses `collectionValues`, `registry` and `values`;
`collectionRefTrap` uses `collectionMembers`, `collectionTrap`, `collectionValues`, `proxy` and
`values`; `computedCollections` uses `collectionMembers`, `collectionValues`, `computed`, `handle`,
`proxy`, `tracking` and `values`; `collectionMembers` uses `tracking` too.
`collectionWrites` also uses `collectionKeys` (which uses `collectionValues` and `node` as a type).
`collections/react/index` (the entry `rocket-state/collections/react`) uses `collections/index`,
`values` and `collections/react/renderEntryRows`, which uses `entryRows`, `entryRowsCommit`,
`computedEntryRows`, `renderedEntries`, `collectionKeys`, `collectionNodes`, `collectionValues`,
`computedCollections`, `listedCollection` and the React bindings' `listRow` and `readerStore`;
`entryRows` (the store) uses `collectionKeys`, `computed`, `tracking`, `computedEntryRows`,
`entryRowsCommit`, `renderedEntries` and the bindings' `readerStore`; `entryRowsCommit` (what runs
in the commit) uses the bindings' `listRow` and `syncExternalStore`, and `entryRows` and
`renderedEntries` as types only; `renderedEntries` (what a render is made of) uses
`computedEntryRows`, `entryRowsCommit` and `handle`; `computedEntryRows` (the rows of a computed
`Map` or `Set`, 2026-12-04) uses `entryRowsCommit` and `handle`. `collections/index` also uses
`listedCollection` (which uses `collectionMembers`, `collectionValues` and `computed`) since
2026-12-04. Nothing outside `src/collections/`
imports them (the tests aside), and `src/react/` imports nothing of `src/collections/`.
`proxy`, `registry`, and `handle` import `node`
as a type only. Subpath modules (`react`, `reducer`, `async`, `devtools`, `collections`) import these
internal files directly; the core never imports them.

## The benchmark harness

The Krausest harness (`benchmarks/krausest/`) follows the official runner: its CPU slowdowns,
warm-up steps and run counts, and its server (`lib/server.mjs`): nothing is compressed for the
CPU, memory and Lighthouse runs, and brotli is applied per request for the first paint
measurement only. "Consistently interactive" and "first paint" therefore follow the uncompressed
size of the bundle. Nothing else may run on the machine during a benchmark: the run records
the share of processor time in use (`metadata.machine`: before it starts Chrome, and per
benchmark), `BENCHMARKS.md` prints it, and `pnpm bench:table` says so when other programs were
using the processor. The load average is no measure of this: it is 3 to 5 on an idle desktop.
The run also records whether the machine was on AC power or on battery for each benchmark
(a laptop on a low battery runs slower without looking busy), and `pnpm bench:table` says so.

Chrome runs in a window on the screen, as the official runner's does (`launchChrome`,
`--headless` turns it off): headless Chrome paints on a fixed 60 Hz clock and a click's
paint waits up to 16.7 ms for its next tick, which is more than the whole of the short rows
and hid every lead under a millisecond (`benchmarks/krausest/README.md`, "A visible
window"). So the display must stay on and the window uncovered for the whole run
(`caffeinate -dims`), and `pnpm bench:table` says so when a stored run was headless.
The window opens on the main screen and the run records how many frames a second it is
given, at its start and after every benchmark (`measureFramesPerSecond` in `lib/chrome.mjs`):
on a second monitor at 60 Hz every paint waits for the monitor's tick, as in headless Chrome,
and a monitor that sleeps or wakes in the middle of a run puts its rows on two clocks
(an earlier run did; `benchmarks/krausest/README.md`, "One screen"). `pnpm bench:table` says so
when the figure changed during a run.

The measured click is made after a random wait of up to one frame
(`waitForRandomFramePhase` in `run.mjs`): the paint that ends a measurement waits for the
next tick of Chrome's 60 Hz clock, and without the wait each app's click fell at its own
fixed point of that cycle, which was worth a millisecond or more on the short rows, for or
against an app (`benchmarks/krausest/README.md`, "The click and the frame clock"). Keep it
the last thing before the click.

**First paint is measured as the official run measures it, on average** (decided
2026-11-30). The official run (commit 0f4e789 of js-framework-benchmark) compresses every file
of 1024 bytes or more with brotli at quality 11 on every request (`server/app.ts:63-64`), sends
`Cross-Origin-Opener-Policy` and `Cross-Origin-Embedder-Policy` with every `index.html` (`app.ts:90-93`), so the page is
cross-origin isolated, and takes one sample in a new browser and publishes it
(`common.ts:73`, `NUM_ITERATIONS_FOR_BENCHMARK_SIZE: 1`). Ours compressed the same way but
sent no such headers, so Chrome gave paint times in whole 4 ms steps, and took five samples
of one app back to back: intervals of zero, and a figure that was one build's luck. Now
`lib/server.mjs` sends both headers with every `index.html` (for every run, as the official
server does: Lighthouse's `total-byte-weight` grows by their 85 bytes, the same for every
app), and first paint is a phase of its own (`--benchmarks 43`): 30 loads per app
(`--first-paint-runs`), interleaved over the apps, and in each the server appends a comment
naming the load to every script (`/*build 7*/`, the same sequence for every app; the bytes
rows still read `sizes.json`, and no other measurement ever sees the comment). The comment
is there because the server's compression time is a lottery: it was measured at
1.19 ms per KiB of uncompressed bundle (R² 0.993), with a spread of about 3.4 ms (sd) that a
few bytes of content that change nothing move up or down, so the mean over 30 comments is
the expected value of the official single sample without one build's luck. Five of our
first-paint losses (Zustand, Jotai, Valtio, Redux, Recoil) are bundle-size losses that no
rebuild flips; the lottery decided only Legend-State and Redux Toolkit. Measured this way,
two later runs read Legend-State as a clear loss (4% and 3%) and Redux Toolkit as a clear
win (2% and 3%), where an earlier run read them as about a loss and about a win; a tie with Redux
Toolkit had been expected.

`node benchmarks/krausest/profile.mjs --app A --benchmark NN [--library <dist folder>]` shows
where the JavaScript time of one row goes; it is a tool, never a source of published numbers.

## The docs site

`docs/` is the website (VitePress), published at rocket-state.com. The header names five arms
(`nav` in `docs/.vitepress/sidebar.ts`): Why (`why/`), Agent (`agent/`: the MCP server for any
state library, the way in), Libraries (a menu of `LIBRARIES` in `theme/libraries/libraries.ts`, and
`libraries/`, one folder and one sidebar file under `sidebar/libraries/` per library), Engine
(Rocket State's own state: `learn/`, `from/` and `recipes/`, which keep their addresses and share
one sidebar, the part a reader is in open and the others folded) and Reference (`reference/`), then
the blog (`blog/`, below). The
Agent arm's step drawings are data (`components/agentFlows/`, drawn by `AgentFlow.vue`). A page
that moves keeps its old address alive in `docs/public/_redirects` (Cloudflare Pages), and the page
it lands on sends an old heading id on (`MovedAnchors.vue`). The site opens dark for a first visit (`appearance: 'dark'` in `config.ts`). A page
title names the problem; the chips under it in the sidebar are the things a developer types and
link to heading ids on the page, so keep those ids when you edit a heading. The home page is
`docs/.vitepress/theme/landing/` (the logo in every page's header is `RocketMark.vue` there;
the replay in the hero is scripted in `scene/scenarios.ts`, whose tool names and event fields
must stay the ones the MCP server returns; a section of the home page arrives when the
reader first scrolls to it and starts moving only then, through `landing/useReveal.ts`,
which a new section must use too). The theme, the
step-by-step diagrams and the charts are in `docs/.vitepress/theme/`; the live demos
(`theme/demos/`) run the library's source through an alias. `pnpm docs:check` verifies every
sample, import, link and anchor, and that no title or description has a colon YAML would
take for a key; it runs before every docs build.

**A step drawing** (2026-11-27) is `<StepFrame>` (`components/StepFrame.vue`: the code that
is running, in the stage's editor, the drawing under it, a caption and the stage's controls)
around tiles and wires (`components/visual/VisualNode.vue` and `VisualWire.vue`; styles
`rv-*` in `styles/visuals.css`), drawn 640 wide in the language of the home page's mission
panel. Twenty-two of them are registered in `theme/index.ts`; a new one is looked at frame by
frame in the browser (a note on a wire, a tile under another and a clipped note were each
found that way). `<LiveStage chapter="..." />` puts one chapter of the home page's stage on a
doc page, and `<LiveStage demo="..." />` a page's own app (`demos/quickstart/`,
`demos/devtools/`); `SyntaxStage` and `mission.tsx` were only added to for that.
`<FromGlance>` opens every "Coming from" guide (gain, trade, the move), and
`<CodeCompare stack>` puts a pair of long samples one above the other; the pairs that stay
side by side are formatted 52 columns wide. The first page of "Coming from" is
`docs/from/index.md` (`/from/`). The home page counts the files of `docs/from/` as migration
guides and leaves that one out (`MIGRATION_GUIDE_COUNT` in `landing/era/eraData.ts`, changed
on 2026-11-27): a new file there that is not a guide must be left out
the same way. A doc page's visuals
are the home page's own parts, brought over (`<BenchRaces>`, `<AgentScene>`, `<LiveProof>`,
`<ProofTiles>`), or pictures drawn to that standard; each sits in an element with the class
`vp-raw`, inside which the theme's rules for a page's text do not apply (`config.ts`, the top
of `styles/vitepress.css`). The shared text parts are in `styles/docs.css`: `<Cards>`, the
counted figures (`<BenchHeadline>`, `<AddedSize>`, `<BenchGap>`), `::: details`, and one
`<p class="next">` at the foot. A figure in prose is read from the repository by a component,
never typed. A page that sells carries no list of shortcomings: each lives on
`/why/trade-offs` as a choice with its reason (`<Tradeoff>`), and other pages link there. The writing rules are in
`CONTRIBUTING.md`.

**The hero's scenes are replays of real runs** (2026-12-11; `landing/scene/`). The two stories,
the bug in the Claude window and the coupon in the ChatGPT window, are written once
(`scenarios.ts`) and played for every library in `LIBRARIES`; the row under the replay
(`LibraryPicker.vue`) puts one on stage and calls `pickLibrary()`, and the replay moving on to the
next library never does. What differs per library is an entry of `libraryScenes.ts`
(`scene/libraries/<id>.ts`): the lines of code the agent changes, what it concludes, and a
fixture, `scene/fixtures/<id>.json`, from which every row of a tool's result and every line of the
developer panel is read (`fixtureRows.ts` picks and shortens, and writes nothing of its own). A
fixture is written by `pnpm docs:hero-scenes [<id>...]` (`docs/scripts/capture-hero-scenes.mjs`):
each library's shop (`docs/scripts/hero-scenes/<id>.capture.tsx`, the installed release with its
React binding, in jsdom) is reported by its adapter from `src/` to a real server, and both stories
are played with the server's own loop (`get_state` and its cursor, the click, `wait_for_event`,
`get_event`); the capture fails unless the page shows what the story says (the badge at 0, then 1; the total from
$40.00 to $36.00), and a stand-in for the Redux DevTools extension records what a library sends it.
`tests/docs.heroScenes.test.ts` replays every scene and fails on a row, a panel line, an argument,
a quoted name or a changed line that the fixture or the captured shop does not hold, on a
fixture made with another release than the one installed, and on an "engine" mark (what a write
woke, `triggeredBy`, which only the engine reports) outside Rocket State's scenes. A new release
of a library, or a change to an adapter's events, is a new capture. `<AgentScene library="<id>" />`
plays one library's two scenes, with no row; the README's picture (`build-readme-agent.mjs`)
is Rocket State's bug. The README's row of libraries (`build-readme-libraries.mjs`, in
`pnpm docs:images`) is the picker's tiles drawn still, from `LIBRARIES` and the logos
`<LibraryLogo>` draws.

**A race table marks a tie in green** (2026-12-04; `landing/bench/BenchRace.vue`,
drawn on the home page and, through `<BenchRaces>`, on doc pages). A tie is the report's verdict
`tied` in `benchmarks/comparison.json` (`Contender.isTied`), never worked out from the figures. A
tied library's row is green and says "tie"; in a table with a tie Rocket State's row is green too,
with a green "tie" pill in place of "fastest". A table without a tie keeps the orange row. A
difference under 2% prints one decimal (`formatExtra`), because 1% or less is a tie.

**Every version of the docs is its own build of the site, from its release tag** (2026-12-04).
The newest is built from `main` at the root, an older one from its tag under `v/<major>/`
(`docs/scripts/build-versions.mjs`, `pnpm docs:build:versions`; which versions:
`docs/.vitepress/versions.config.json`; a release needs nothing by hand). A copy of the Markdown
per version was not taken: an old page would run today's demos and print today's figures.
`docs/.vitepress/docsVersion.ts` says which version a build is (`DOCS_BASE`, `DOCS_VERSION_PATH`,
`DOCS_VERSION`) and is also the mark that a tag can be built as an older version. The menu in the
header (`VersionSwitcher.vue`, on doc pages and never on the home page's layout) and the notice
on an older version's pages (`OldVersionNotice.vue`) read `versions.json` from the site root at
run time, so a build that is never made again lists versions newer than itself: **a field of
that file may be added, never renamed or given another meaning** (`theme/versions.ts`). An older
version has no home page (its root and its title lead to its first doc page), no sitemap, no
canonical link, no `llms.txt`, no `_redirects`, and `noindex`. A link the theme builds from the
page's path must take the build's base off first (`DocEyebrow.vue` did not, and was empty under any base).
`CONTRIBUTING.md`, "Versions of the docs", is the maintainer's page. Proven on 2026-12-04 with
two tagged commits in a scratch repository; real tags and Cloudflare Pages have not run. CI keeps
no cache of the older builds (2026-12-10: see "Release compatibility checks", no job that holds a
secret restores a cache). **A pre-release is never an older version** (2026-12-05, for the launch as
"0.1.0-alpha.0"): `build-versions.mjs` builds older versions from release tags only, and while
`main` is a pre-release the root shows it with its stage, `0.1 alpha` (`toDocsLabel` in
`docsVersion.ts`; the newest build's label is read back from the `versions.json` it writes, so
the script names no label of its own). Where the bar has no room (768 to 879px, 960 to 1039px)
the menu's button drops its `v` and chevron and draws the stage as one sign, `0.1α`. Proven
with tagged commits in a scratch repository, alpha only, then beta, then the first release.

Numbers on the site and in the README are never typed by hand. `pnpm bench:report` writes
`BENCHMARKS.md`, `benchmarks/comparison.json` (read by the charts), two marked blocks in
`README.md`, and the README's images in `docs/public/readme/`.

**Every state library an adapter serves has pages of its own** (2026-12-11), under
`docs/libraries/<id>/` with a sidebar file `sidebar/libraries/<id>.ts`, for a developer who uses
that library and may never have heard of the engine. The rule for their depth: every export, every
option, every kind of event the agent can read, every label and every limit of the adapter is
explained, each with a drawing or a live example where one helps, and the chapters follow from what
the adapter does, not from a template (Redux's: a first page that sells and shows the agent at work,
setup with a live store, what the agent reads, async work, stores and labels, the options, what
never leaves and what it costs, a worked session, the reference, the tested releases, and a door to
the engine). They are built from shared parts in `theme/hub/`, registered in `hub/register.ts`:
`<HubHero>` (the band under the first page's title: the library's logo and entry point from
`LIBRARIES`, the session, the agent, the one import, and the count of releases read from
`compatibility/verified.json`); a live stage made with `defineLiveStage()`, which runs the real
library and its real adapter in a Web Worker of its own (`hub/stage/runStage.ts`: the worker's own
`fetch` takes the session's requests, so nothing of the page's is replaced and the session is the
stage's alone) and shows what the app sent and what an agent reads of it, worked out by
`StageReader`, which follows the server's `EventStore` with the server's own functions because that
cannot load in a browser (`node:crypto`), and which `tests/docs.hubStage.test.ts` holds equal to the
real server event for event. A library whose app needs a page (React's own hooks, Recoil) makes
the same stage with `defineFrameStage()` and runs it with `runFrameStage()` in a same-origin frame
(`hub/stage/runFrameStage.ts`): the same messages, the same reader and the same look, the frame
standing where the buttons do and its app rendering into the element it is given. A frame, because
it is a window of its own: its `fetch`, its `error` events (`reportErrors()`), its React and its
DevTools hook are not the page's, so neither a replaced global nor a thrown error reaches the page;
same-origin, because its module is one file of the site's, which a frame of no origin could not
load. That file is bundled apart from the site, by the site's configuration (`stageFrames` in
`hub/stage/stageFrames.ts`, imported as `./x.frame.tsx?frame`), with esbuild, the same way on the
dev server and in the build: React's development build, so that owner stacks give a hook's change
its `origin`; no minifying, so that an error lists the components the source names; one script
named after its content, so that the built site reports what the dev server reports, field for
field; and, for `?frame&react=18`, `react` and `react-dom` taken from the React 18 copies the
repository installs, for that frame alone (Recoil does not run on React 19). The site's own
bundles are not touched. Every other library uses the worker, whose script is bundled the same way
(`workerModule: () => import('./x.worker.ts?stage')` in `defineLiveStage()`), so that a stage on the
deployed site runs each library's development build, as a developer does: MobX's `spy`, which its
production build turns off, names every action. (`createWorker` still works, built by Vite's worker
pipeline as an app ships: minified, with production builds.) The other parts are a replay of an
agent at work made with `defineAgentReplay()` from steps (`hub/replay/replayScript.ts`), for a story
of the library's own beside the hero's (`<AgentScene library="...">` on its first page);
`<HubResult>` (a tool's result drawn field by field, a note beside each field a page explains),
`<HubRows>` and `<HubRow>` (events as a list shows them; an event's `origin` is drawn before its
action there, on the live stage and on a replay's card alike, as `eventText.ts` writes it),
`<HubCompare>` (an option's before and after), `<HubSession>` and `<HubStep>` (a worked session,
tool by tool),
`<HubDoor>` (what the engine adds, and the library's "Coming from" guide, or links of the page's
own where the library has none) and `<HubSize>` (an entry's size limit in a sentence). Each arrives
through `useHubReveal()`, the home page's `useReveal`. A row leaves an absent action out for a
library whose adapter names none or few (Valtio, Jotai, Legend-State, Recoil, `useState`), and says
"none" for one that names them, where a change no action made is information (`drawsAbsentAction`
in `eventText.ts`). A stage may name several labels (`labels`, an atom each), and a replay's
`report` the label it is of. A library that draws something of its own from its stage's session
(XState's machine) puts it in `<HubLiveStage>`'s `drawing` slot and hears every message with
`@message`, rather than wrapping the worker. What a library calls what it reports ("your atoms,
as they are") is said once, in `hub/libraryWords.ts`, and so are the facts of a hero that are
not the same for every library (React's hooks stay in a production build, without the session;
Recoil is archived, so no new release will be tested). A frame's height is the bottom of what its
app renders, measured on the app's element, so the frame shrinks with it. The root type check does
not take in the theme, so `tests/docs.themeTypes.test.ts` type-checks every `.ts` and `.tsx` file
of `hub/` and
`libraries/`, workers and frames included (a `.vue` file is checked by nothing but the build). What
belongs to one library (its stage's worker or frame and app, its replay's script, a drawing only
it needs) is in `theme/libraries/<id>/`, registered under the library's name (`<ReduxLiveStage />`).
A new
library's pages do what Redux's do: every result, event and row they show is copied from a real call
of the server (a scratch test against `tests/helpers/mcpServer.ts` records one), never written from
memory; every sample is whole and type-checks on its own against the library as the project installs
it (`tests/docs.librarySamples.test.ts`); no figure is typed; and each page is looked at at 1280 and
375 px, dark and light, and with reduced motion.

**The home page tells one story, the agent tooling first and the engine after the turn**
(2026-12-11). From the top: the hero; the code that connects the reader's own library
(`LandingStores.vue`); every library and a pod reporting to one session (`LandingMission.vue`);
every release of every library tested (`LandingFlight.vue`); the turn, the engine's own hero,
which holds the line "Reactive state for React and TypeScript" (`LandingEngine.vue`); then the
engine's four sections (the live code, the benchmarks, "Launch from any orbit", "Built for the
Agentic Era"); the two ways in, the engine's last (`LandingStart.vue`); the footer, whose lists
follow the navigation. Every new section arrives through `useReveal` and moves only once it has.
The library a section shows follows `pickedLibraryId` and only a click writes it; until then the
code section shows Redux. **What these sections show is run, not written down**: each library's
file in `landing/stores/samples/` is shown from its `#region snippet`, checked by `pnpm typecheck`
(the types in `tests/docs.homeStores.test.ts` name every file), and run against a real server by
`tests/docs.homeStores.*`, which checks the event the section prints for it
(`stores/storeEvents.ts`); the one-session scene's shop is built with the real libraries by
`tests/docs.homeMission.test.ts`, which checks every value and event of `mission/missionStores.ts`.
Those tests run in the `core` project with a document of their own (`provideDocument`), because the
`react` project's transform refuses `rocket-state/...` before any mock is in place. Every figure is
read: the release counts from `compatibility/verified.json`, the engine's from the benchmark
report, the size gate and the React record (`engine/engineFigures.ts`). A scoped style never
starts with `:global(.x) .y`: Vue keeps only `.x`, and `.rs-js` or `.dark` is the page's root
(a clip path there once blanked the whole page); write `.x .y`, or `:global(.x .y)` whole.

**The blog is the site's, not a version's** (2026-12-11; `docs/blog/`, `theme/blog/`, the
`blog*.ts` files beside `config.ts`). An article is written once, for the site, so only the newest
build has `/blog/`: an older version's build excludes `blog/**` (`blogExclusions` in
`blogVersion.ts`), its header's "Blog" leads to the site root's blog (`blogNavItem`, a full address
that VitePress does not put under the version's base), its `buildEnd` takes out the blog's public
files, `robots.txt` and `_headers`, and `build-versions.mjs` strips the same from every older build.
`tests/docs.blogVersion.test.ts` proves it with the variables the script hands a build. Its pages
wear the home page's header bar and footer (`pageClass: rs-landing rs-blog`, set in `blogPages.ts`;
`BlogFooter.vue` draws `LandingFooter.vue`), its headers are the hero's, and an article is
VitePress's doc layout without the sidebar, its parts in the layout's slots (`blog/register.ts`).
"On this page" is VitePress's own outline, made to stay in its column (it is pinned to the window
upstream, which would lay it over the header).

Every part reads an article through one function, `toBlogPost` (`theme/blog/posts.ts`), from what
VitePress's own content loader parsed (`blogPosts.ts`): the pages' data (`posts.data.ts`), the head
and structured data of each page (`blogPages.ts`), the feeds and the Markdown copies
(`blogOutput.ts`, in `buildEnd`), `llms.txt` and the scripts. Two things are read before VitePress
reads any page, from plain lines of the frontmatter (`blogFiles.ts`): which files are drafts
(`srcExclude` in production) and which topics have an article (a topic's page is made from
`blog/topics/[topic].md` only then, so no topic page is ever empty); `docs:check` holds those lines
equal to the YAML. Dates are typed, never read from git (pull requests are squashed): a blog page
has no `lastUpdated`, and its sitemap date is `updated ?? date`.

**What a crawler is told is what a reader sees.** The FAQ is drawn on the page and written into
`FAQPage` from the same `faq` entries (valid schema.org; no rich result is expected of it); the
takeaways, the dates, the author and the topic likewise feed the page, the feeds, the
`BlogPosting` and the Markdown copy. The structured data is built by
pure functions (`structuredData.ts`), each tested for the properties its type needs. Every page of
the site now gets `og:*` and `twitter:*` once, from `socialHead.ts` in `transformPageData`; the
site's `head` keeps only what is the same everywhere (`og:site_name`, `twitter:card`), so no page
carries two of a tag. Each published article is also written as clean Markdown at
`/blog/<slug>.md` (`markdownCopy.ts`): a figure becomes its caption, an imported sample its code, a
counted figure a link to where it is measured; `docs/public/_headers` serves it as Markdown and
names the page as canonical with a `Link` header. (`/blog/*.md` relies on a splat followed by a
suffix, which Cloudflare's grammar allows and its documentation never shows: check the headers with
`curl -I` after the first deploy that has an article. No rule of `_redirects` reaches these
addresses, `llms.txt` or `robots.txt`: `tests/docs.blogHeaders.test.ts`.) `pageToMarkdown`
(`docs/.vitepress/pageMarkdown.ts`) writes any page of the site this way, from its source, title,
description and address; the blog adds an article's facts, takeaways and questions around it, and
writing the docs pages' copies is a loop over their files. `docs/public/robots.txt` is written by
`docs/scripts/build-robots.mjs` from one list (`docs/.vitepress/crawlers.ts`, each vendor's tokens
with the page that documents them): every crawler may read everything, each vendor's crawlers are
a group of their own under a comment, and every group, `*` included, states the Content Signals
Policy's signals, all allowed, under the policy's text. An author has a page
(`/blog/authors/<id>`, made as a topic's is, once they have an article): a `ProfilePage` whose
main entity is the person or the team, which an article's `BlogPosting.author.url` names. Dates in
the structured data are moments with their time zone (`T00:00:00+00:00`).

**An article shows what the server returned, never what someone typed** (2026-12-11;
`theme/blog/articles/`, `covers/`, `visuals/`, `facts.ts`; CONTRIBUTING.md, "Illustrating an
article"). What an article shows of a running app is captured by `pnpm docs:blog-captures` from the
server this repository builds (`dist/cli.js`), each run in a process of its own, the agent's side a
script of tool calls over stdio; the capture is committed and never edited, and `docs:check` fails
when it is missing or was made with another release than `package.json`'s. Its ids and times change
with every capture, so they are not held to anything: the page reads each of them from the capture
(a `<Fact>`, a visual, a quoted snippet), so a new capture moves the text and the drawings together,
and the test beside the article's code (`recipes/blog/<slug>/`) holds what the text says of it
(which write removed the item, what the screen ended on). Everything an article owns is under its
slug, and the shared parts find it by its folder (`import.meta.glob` in the theme, a listing of the
folders in the scripts, and the same listing written out for esbuild in `theme-bundle.mjs`), with
one share-image record per article: articles are written side by side without touching one file
in common. An article's own cover is one `<svg>` with its animation in its own
`<style>`, so it plays through an `<img>` with no script and its rules reach nothing else on the page;
every element is drawn at the frame its story ends on and animated from its first frame to that one,
so the rest needs nothing to show it: reduced motion turns the animations off, and the share image is
drawn with reduced motion emulated. A visual is data plus a kind drawn in `StepFrame`; a step changes
only colour and opacity, so the first frame the server renders is its final size.

**The built site is read as a crawler receives it** (`docs/scripts/check-built-site.mjs`, after
every `pnpm docs:build`): every page has its `<title>`, its description and each tag of
`REQUIRED_TAGS` exactly once, every blog page one canonical link and no refused snippet, no draft
appears anywhere, every published article has its Markdown copy, and `robots.txt` is the
repository's file. The header bar of the home page is drawn afloat by the server and moves back to
the page's width as the page runs (VitePress marks it `top` only then); on the blog it is held at
the top's look until the page has run (`rs-blog-live`, set by `BlogFooter.vue`), so the page does
not move as it loads.

**A cover is drawn from the slug** (`theme/blog/cover/`). No article has a picture made by hand:
`drawCover` turns the slug (and a `cover.variant`) into a seed, and the topic into a motif (an
agent's link, the reactive graph, a race, a launch, a crowd of satellites), over the night every
cover shares: the home page's globe and its land, its dotted orbits, its dot grid and its orange
light. The same markup is the header's (in the page, where `blog-article.css` moves it unless the
reader asked for less motion), the cards' (the file `pnpm docs:blog-images` writes) and the share
image's background (drawn in Chrome, as `build-og-image.mjs` draws the site's). Dots are drawn as
zero-length round-capped strokes grouped by size, so a cover is about 10 kB. The share images are
committed with a manifest of what each was drawn from, which `docs:check` compares with the
articles without Chrome.

**Every page is also Markdown, for an agent** (2026-12-11; `docs/scripts/build-page-copies.mjs`,
after `vitepress build` in `pnpm docs:build`). Each page is written at its address plus `.md` (a
folder's page at its `index.md`), linked from its head and from `llms.txt`, by `pageToMarkdown` with
the site's renderer (`theme/markdown/`): every registered component has a decided form
(`componentForms.ts`, which `tests/docs.pageCopies.test.ts` holds to the list of registered
components): figures read from the repository become those figures, read by the components' own
functions (`figureMarkdown.ts`, bundled with the site's aliases); the page's own words are kept; a
live demo or a drawing becomes one sentence that links to its page. The home page's copy is an
overview of the product (`homeMarkdown.ts`). `llms-full.txt` is every copy in `llms.txt`'s order.
Each copy gets an exact `_headers` rule (Markdown type, canonical `Link`): Pages documents exact
paths, a splat that ends a path, and whole segments as placeholders, and reads at most 100 rules,
so the copies that matter most get one (`copyHeaders.ts`) and the build says how many. The rest are
served with Pages' own type for `.md`, which `pnpm docs:check:live` reads after a deploy.

**The rest of what a crawler reads** (2026-12-11). The home page carries `WebSite`, `Organization`
and `SoftwareSourceCode`, and every docs page a `TechArticle` and its `BreadcrumbList`
(`siteStructuredData.ts`, every fact of the project read from `package.json`). The map of every
page's script is one shared file (`metaChunk`), not 85 kB inlined in each page. `favicon.ico` and
`apple-touch-icon.png` are drawn from the logo (`build-logo.mjs`). The built-site check reads every
page's headings (one `<h1>`, first, no level skipped; VitePress's sidebar titles its groups with
`<h2>`, which is counted apart as the theme's, not silenced). `pnpm docs:check:live [origin]` reads
the deployed site by hand after a deploy, politely. After a deploy, `deploy-docs.yml`'s last job
tells IndexNow which addresses changed (`indexNow.ts`, `docs/scripts/indexnow.mjs`): the build job
works the list out before the deploy replaces the live sitemap, and the last job posts it with
curl, holding no secret and running none of the repository's code; IndexNow trusts the key file the
site serves.

## Release compatibility checks (`.github/scripts/compatibility/`)

- **One engine, thirteen lines** (2026-12-10). A line is one library and series: React, Redux, Redux
  Toolkit, Zustand, MobX, Valtio, Jotai, Recoil, Legend-State 1 and 2, the pre-releases of Legend-State 3,
  XState, XState Store and TanStack Query (`lines.ts`). Each says which packages must have published a version, how a candidate is
  installed (Legend-State 3 under the alias the tests import, `@legendapp/state-v3`), which
  versions it follows (an anchored pattern: a stable line never takes a pre-release, and the
  line of Legend-State 3 takes its `alpha`, `beta` and `next` pre-releases, which semantic
  versioning sorts in that order), and its test command (the whole suite with
  coverage for React, which includes the adapter of React's hooks; the adapter's own test files
  for the others, kept complete by `tests/compatibility.workflows.test.ts`). The versions each
  supports, `minimum`, `excluded` and `pinned`, are one table, `supported-versions.ts`. Versions
  sort in semantic versioning's order (`beta.9` < `beta.48` < the release), compared as digit
  strings, and a version reaches a command only after an anchored pattern and a length check.
- **The site's own tests step aside when another React is installed** (2026-12-11). React's
  line runs the whole suite, and six files of it test the site, not the library, on the set of
  libraries the site is built with: the recorded runs of the home page's scenes name the React
  they were made on, a stage's frame is bundled with the installed React, and the samples'
  libraries ask for a React of their own (`SITE_TESTS` in `vitest.config.ts`). On another
  React they failed (four pinned versions, and the watchdog would have opened an issue for
  every new React), so the suite leaves them out unless the installed React is the one the
  recordings name. What keeps that from hiding them for good is `pnpm docs:check`, which no
  compatibility run runs: it fails when a recording was made on another release than the
  installed one, and says to record again (`pnpm docs:hero-scenes`).
- **Two jobs per watchdog, so that the code of a release never runs beside a token.** `test`
  (`contents: read`, `persist-credentials: false`) plans the run on the runner, and `report`
  holds the write permissions, checks out the commit `test` ran on (`github.sha`), installs
  nothing and runs no test. `report` computes the plan again (`planRun`: the same commit, lines
  and cap, given to both jobs by one workflow-level `env`) and keeps an entry only if its line is
  the job's whose artifact holds it, its version is one the registry lists for that line, not
  excluded nor verified, and in the plan, and its outcome is one of three words; all else is
  printed quoted and dropped. The adapters' `test` is one job per line (a matrix), each with its
  own artifact, `compatibility-results-<line>`, so a release can lie about its own line and no
  other. A registry that publishes between the two jobs can shift the plan; what falls out of
  it is dropped and tested again the next day.
- **Each candidate runs in containers, never on the runner** (`container.ts`, 2026-12-10). The
  runner holds what a release's code must not reach: the job's read-only `GITHUB_TOKEN`, the
  Actions runtime token and cache URL (in the environment of every action's process, and in
  `Runner.Worker`'s memory), and passwordless `sudo`. With them, code on the runner could write
  Actions cache entries in `main`'s scope, which `main`'s jobs restore (Adnan Khan, "The
  Monsters in Your Build Cache", 2024). So the runner only builds an image (`node:26-slim` and
  the `packageManager` pnpm), puts `git archive HEAD` into a baseline Docker volume and installs
  the lockfile there; then per candidate, in a fresh volume: copy the baseline (no network),
  `pnpm add --ignore-scripts` and the version check (`install-candidate.ts`; network, but no code
  of the release runs), then the tests (no network at all). Every container runs as `node`, with
  every capability dropped, `no-new-privileges`, private PID and IPC namespaces, a fixed
  environment, named volumes only: no bind mount, no Docker socket, no host network. The runner
  reads back exit statuses alone (`container-steps.ts`); nothing a container wrote is read,
  trusted or run outside it, and the volume is deleted. A release's code can still change its
  own volume, exhaust its CPU and memory until the time limit, lie about its own result, and
  attack the kernel: a container escape would give it the runner again. The install container
  has outbound network, including the cloud's metadata address, but runs only pnpm, the locked
  dependencies' scripts and the engine. Locally the same path is the default;
  `--no-container` installs into the working tree and runs the code as the person, and is
  refused while `package.json` or `pnpm-lock.yaml` differ from `HEAD` (a killed run leaves a
  candidate in them).
- **No job that holds a secret or an identity token restores a cache** (2026-12-10). Any job
  that runs on `main` can write Actions cache entries in `main`'s scope, and an entry, once
  written, is kept: whoever writes a key first decides what every later restore gets, and a key
  that names a lockfile hash or a tag's commit can be computed before its legitimate entry
  exists. `release.yml` (`id-token: write`) and `deploy-docs.yml` (its build is deployed with the
  Cloudflare token) therefore restore nothing: no pnpm store, no `docs-versions-*` (each older
  version of the docs is built from its tag at every deploy), and `package-manager-cache: false`
  says so to `setup-node`. `ci.yml` still restores the pnpm store: it holds no secret and no
  write permission, the worst a planted store does there is fake a check or run code with a
  read-only token, and `release.yml` runs every check again from the registry. The artifacts a
  job downloads are its own run's.
- **`compatibility/verified.json` is the record; README's two tables are generated from it**
  (`readme-blocks.ts`), between markers, and running the generation twice changes nothing.
  React's table has one row per major and the adapters' one row per library, never one per
  release: each row gives the range, the count and the newest release, so a release that passes
  changes a row and adds none. (React's table was one row per release, held to its hand-written
  bytes by a test, until every release was tested on 2026-12-11: 57 rows, and a test that the
  watchdog's first recorded release would have failed.) The lines are in the
  configuration's order with React first, so that the React pull request and the adapters' one
  change parts of the file far enough apart for git to merge both.
- **The review branch is the tested commit plus one commit that changes the record alone**,
  and its pull request is opened or updated by the run that pushed it. The record is a claim
  about the tested commit, so it is made on it; if `main` has since changed what decides the
  plan or holds the record (`.github/scripts/compatibility/`, `compatibility/verified.json`),
  `report` records nothing and the next run tests again. A pass waiting there is tested again
  the next day (it is not on `main`), but the branch is pushed only when it would record other
  versions than it does: the same versions leave it, its dates, the owner's approval and its
  checks alone (`review-branch.ts`), and a pass recorded again keeps the day it was first
  recorded. A branch that changes more than the record is replaced by the next run, and fails
  `ci.yml`'s `review branch` check; that check cannot stop a writer who pushes to the branch
  after it ran (`SETUP_CHECKLIST.md`). A failing release is tested every day until it passes or
  is `excluded`; its issue is opened once and closed by the pass. An issue counts only if the
  workflow's account opened it (`issues.ts`): another one with the same title neither stops the
  watchdog's nor is closed by a pass. One run opens at most five issues and lists the rest of
  its failures in one summary issue of its watchdog.
- **The required checks of a watchdog's pull request are started by the watchdog.** A pull
  request opened with the job's token starts no `pull_request` workflow, while a
  `workflow_dispatch` is allowed, so `report` runs `gh workflow run ci.yml --ref <branch>`
  (`actions: write`), and `ci.yml` has `workflow_dispatch` for it (its `commitlint` job is skipped
  then; a dispatch on a branch other than `main` cancels the one before it). That those check
  runs satisfy the ruleset, because they report on the head commit, is expected and not yet
  seen; `SETUP_CHECKLIST.md` says what the owner does if they do not appear.
- **`pinned` is also `ci.yml`'s `react` and `adapters` matrices and `REACT_VERSIONS` in
  `scripts/run-gates.mjs`**, which stays a written-out list because the docs site reads it as text
  (`eraData.ts`). `tests/compatibility.workflows.test.ts` fails when any of them differ.
- **The engine is TypeScript that Node runs as it is** (type stripping, Node 24.2 or later;
  `import.meta.main` marks the commands): `pnpm typecheck` checks it and the tests import it,
  which a JavaScript script without declarations would not allow (`allowImportingTsExtensions`
  in `tsconfig.json`). The pure modules (`versions`, `selection`, `results`, `verified-data`,
  `readme-blocks`, `record`, `messages`, `arguments`, `issues`, `review-branch`,
  `container-arguments`, `container-steps`) have no side effects; `commands`, `registry`,
  `candidate`, `container` and `github` run commands, always with an argument array. A README
  marker that is missing or there twice stops the record rather than rewrite the wrong table.
