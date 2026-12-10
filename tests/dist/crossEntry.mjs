// Run after `pnpm build`: checks the published files, not the sources.
//
// `rocket-state/async` and `rocket-state/react` are separate entry points, but
// `onCancel()` (from the first) must reach a request started by a pod that
// `useAsyncPod()` (from the second) created. That only works if both entries
// load one shared copy of the module that tracks "the request being started".
// The same goes for `origin()`: made by the core entry, read by three others, and for
// `enableMapsAndSets()`, whose entries must switch on the pods of the core entry.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { origin, pod, satellite } from '../../dist/index.js';
import { asyncPod, onCancel } from '../../dist/async/index.js';
import { rocketStateReduxDevTools } from '../../dist/devtools/index.js';
import { useAsyncPod } from '../../dist/react/index.js';
import { reducerPod } from '../../dist/reducer/index.js';
import { enableMapsAndSets } from '../../dist/collections/index.js';
import { checkMapAndSetSwitch, runCrossEntryCheck } from './crossEntryCheck.mjs';

runCrossEntryCheck({
  assert,
  createElement,
  renderToString,
  asyncPod,
  onCancel,
  useAsyncPod,
  origin,
  reducerPod,
  rocketStateReduxDevTools,
});
console.log('dist (ESM): the entry points share one request tracker and one origin()');

// The ES module build: rocket-state/collections switches on the pods of rocket-state
checkMapAndSetSwitch({ assert, pod, satellite, enableMapsAndSets, where: 'ESM' });

// In one Node program, by the package's own names: an `import` of
// rocket-state/collections/react and a `require` of rocket-state reach one engine (the
// "node" condition hands both the CommonJS build), which nothing switched on yet
const required = createRequire(import.meta.url)('rocket-state');
const withRows = await import('rocket-state/collections/react');
checkMapAndSetSwitch({
  assert,
  pod: required.pod,
  satellite: required.satellite,
  enableMapsAndSets: withRows.enableMapsAndSets,
  where: "Node: import 'rocket-state/collections/react', require('rocket-state')",
});
console.log(
  'dist (ESM): enableMapsAndSets() of rocket-state/collections switches on the pods of rocket-state; ' +
    'in Node, an import of rocket-state/collections/react and a require of rocket-state are one engine',
);
