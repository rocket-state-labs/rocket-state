// The CommonJS build of the same check as crossEntry.mjs.
const assert = require('node:assert/strict');
const { createElement } = require('react');
const { renderToString } = require('react-dom/server');
const { origin, pod, satellite } = require('../../dist/index.cjs');
const { asyncPod, onCancel } = require('../../dist/async/index.cjs');
const { rocketStateReduxDevTools } = require('../../dist/devtools/index.cjs');
const { useAsyncPod } = require('../../dist/react/index.cjs');
const { reducerPod } = require('../../dist/reducer/index.cjs');

import('./crossEntryCheck.mjs').then(async ({ checkMapAndSetSwitch, runCrossEntryCheck }) => {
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
  console.log('dist (CJS): the entry points share one request tracker and one origin()');

  // The CommonJS build: an `import` of rocket-state/collections (Node hands it the
  // CommonJS build) switches on the pods of the CommonJS core this file required
  const { enableMapsAndSets } = await import('rocket-state/collections');
  checkMapAndSetSwitch({
    assert,
    pod,
    satellite,
    enableMapsAndSets,
    where: "CJS: import 'rocket-state/collections', require('../../dist/index.cjs')",
  });
  console.log(
    'dist (CJS): enableMapsAndSets() of rocket-state/collections, imported, switches on the pods of the required core',
  );
});
