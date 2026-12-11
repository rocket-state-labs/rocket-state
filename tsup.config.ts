import { defineConfig } from 'tsup';

/**
 * One entry per public subpath. The entry keys map 1:1 onto the paths in the
 * `exports` map of package.json (`dist/<key>.js`, `.cjs`, `.d.ts`), so adding a
 * subpath means adding it in both places.
 */
/**
 * Fields and methods of the engine's internal objects (`PodNode`, the subscribers,
 * the React stores). Add a name here only if it is used nowhere in the public API and
 * is never a property of something that comes from outside: an option, a prop, a
 * storage adapter, the DevTools extension, a React element. `connect` was once added
 * by mistake and broke `extension.connect()`; `pnpm test:dist` now fails if a name
 * here also appears in a public or external interface (tests/dist/shortNames.mjs).
 */
export const INTERNAL_PROPERTY_NAMES = new RegExp(
  `^(${[
    'currentValue|shallowVersion|modifiedReference|readonlyHandle|rowKey',
    'initialValue|subscribers|addSubscriber|removeSubscriber|dependencies',
    'isSubscribed|onDependencyChanged|isStale|hasFailed|hasAnnouncedChange',
    'recompute|sourceNode|renderVersion|needsRender|rowNode',
    'onStoreChange|detectChange|getChild|readVersion|getSnapshot',
    'evaluate|cleanup|effect|compute|latest|committed',
    'isReadonlyList|version|refresh|parent|handle',
    'rowElements|rowItems|groupNumber|rowRenderer|rowKind',
    'rowKeyExtractor|listNode|shapeSeen|rowGroup|nodeVersion',
    'requestRender|rowsToRender|passesIndex|isKeyed|listRow',
    'commitEffect|changedNodes|newRows|renderedRows|rowList',
    'cancelFunctions|updateCount|itemNodes|isQueued|itemNodesSeen|copiedIn|isReadonlyView|podOptions|replaceValue',
    'computedListNode|listCopier|resetBy|cancelReason',
    'rootValuesBefore|itemNodesBefore|parentsBefore|hasRecordedChange|isFromServerHtml',
    'isMidRun|isStartOwed|readsAlike',
    'storeOnScreen|isFor|hasEmptySlots|heldCopyReaders',
    'pendingCause|reportLabel|reportValue',
    'readValueThen|findItemNodeThen|readComputedThen|noteRootValue|noteItemNodes|noteHeldValue',
    'readWhenHydrating|latestRender|isSame|ownerLabel|copyOfComputedList|ComputedListCopy',
    'persistRoot',
    'disconnectSubscriber|disconnectStore|connectStore|subscribeStore|renderTracked',
    'equalityComparator|selectorSource|selectionFailure|readSelection',
    'mountPod|unmountPod|finishRequest|settledPromise|keyInParent|namedChildren',
    'reportToServer|stopSending',
    'readEntry|resetEntry|presentKey',
    'renderEntryRows|entryPositions|entryRenderer|keysSeenIn|keyChanges|isOfComputedPod',
    'withEntriesFrom|refPodHandler|entryPathStep',
  ].join('|')})$`,
);

/**
 * Internal names whose short name is fixed, the same in every build and every version.
 * `persistRoot` is how `pod()` tells a `persist()` value from anything else
 * (`typeof option.persistRoot === 'function'`): a name esbuild chose could be one every
 * string or list has as a method (`at`), and two builds could choose two. `$P` is on
 * no built-in prototype; `tests/dist/shortNames.mjs` checks the built files.
 */
export const PINNED_PROPERTY_NAMES: Record<string, string> = { persistRoot: '$P' };

export default defineConfig({
  entry: {
    index: 'src/index.ts',
    'react/index': 'src/react/index.ts',
    'reducer/index': 'src/reducer/index.ts',
    'async/index': 'src/async/index.ts',
    'devtools/index': 'src/devtools/index.ts',
    // The switch for the pods of a `Map` and a `Set`, and the same switch for a React app
    // that lists them (decided 2026-12-04: the core entry's size stays the core's). In this one build, so that they shorten the engine's names as the core does.
    'collections/index': 'src/collections/index.ts',
    'collections/react/index': 'src/collections/react/index.ts',
    // The adapters: the state of another library, reported to the MCP server. The switch
    // (`adapters/index`) and one entry per library, none of which reaches the engine. In this
    // one build, so that they share the sender's chunk with the DevTools bridge: an app that
    // has pods and adapters has one session.
    'adapters/index': 'src/adapters/index.ts',
    'adapters/redux/index': 'src/adapters/redux/index.ts',
    'adapters/zustand/index': 'src/adapters/zustand/index.ts',
    'adapters/mobx/index': 'src/adapters/mobx/index.ts',
    'adapters/valtio/index': 'src/adapters/valtio/index.ts',
    // Not an entry of `exports`: what the file Node imports for `rocket-state/adapters/valtio`
    // hands the app's own copy of Valtio to (`scripts/write-node-entries.mjs`).
    'adapters/valtio/withValtio': 'src/adapters/valtio/reportValtioProxyWith.ts',
    'adapters/jotai/index': 'src/adapters/jotai/index.ts',
    'adapters/recoil/index': 'src/adapters/recoil/index.ts',
    'adapters/legend-state/index': 'src/adapters/legend-state/index.ts',
    'adapters/xstate/index': 'src/adapters/xstate/index.ts',
    'adapters/react/index': 'src/adapters/react/index.ts',
    'adapters/tanstack-query/index': 'src/adapters/tanstack-query/index.ts',
  },
  format: ['esm', 'cjs'],
  dts: true,
  treeshake: true,
  splitting: true,
  clean: true,
  // No source maps are published (decided 2026-12-05, after trials in consumer apps:
  // see ARCHITECTURE.md, "Subpath Architecture"). The files in `dist/` are not minified, and they are
  // what a stack trace and a debugger show. The maps named files of `src/`, which the
  // package does not ship (they were published without the source text from 2026-11-30):
  // an app's bundler then had no text for the library's lines, webpack's source-map-loader
  // (Create React App 5) warned once per file, and so did Vite for a linked package. Only
  // Node's `--enable-source-maps` read them, and it named files nobody had.
  // `scripts/write-node-entries.mjs` and `strip-bare-chunk-imports.mjs` need no map.
  sourcemap: false,
  target: 'es2020',
  minify: false,
  // React stays a peer dependency and must never be inlined into the published bundles.
  // So do the libraries an adapter has to import to watch their state (MobX, Valtio and
  // Recoil: optional peer dependencies). Every other adapter is handed the store and
  // imports nothing.
  external: ['react', 'react-dom', 'mobx', 'valtio', 'recoil'],
  esbuildOptions(options) {
    // Property names survive an app's minifier, so every `node.currentValue` an app
    // ships is twelve characters. The names below belong to the engine's own objects
    // only (never to a pod's public methods, an option, or anything a user passes in
    // or reads), so the published files carry short names for them. One build covers
    // every entry point, which keeps the short names the same across all of them.
    options.mangleProps = INTERNAL_PROPERTY_NAMES;
    // (A copy: esbuild adds every name it shortens to the cache it is given)
    options.mangleCache = { ...PINNED_PROPERTY_NAMES };
  },
});
