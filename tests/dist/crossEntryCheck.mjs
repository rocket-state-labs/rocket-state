/**
 * `enableMapsAndSets()` comes from an entry of its own (`rocket-state/collections`, or
 * `rocket-state/collections/react`), and it must switch on the pods that `pod()` of the
 * core entry makes: both entries must load one copy of the engine. `where` names the
 * two copies being tried. Called once per engine, before anything switched it on.
 */
export function checkMapAndSetSwitch({ assert, pod, satellite, enableMapsAndSets, where }) {
  assert.equal(
    pod(new Map([['u1', 'Ada']])).size.get(),
    undefined,
    `${where}: a Map is one value before the switch`,
  );
  enableMapsAndSets();
  const users$ = pod(new Map([['u1', { name: 'Ada' }]]));
  const seen = [];
  const [stop] = satellite(() => {
    seen.push(`${users$.get('u1').name.get()} ${users$.size}`);
  });
  users$.get('u1').name.set('Grace');
  users$.set('u2', { name: 'Hopper' });
  stop();
  assert.deepEqual(seen, ['Ada 1', 'Grace 1', 'Grace 2'], `${where}: the switch reached the core's pods`);
}

/** Shared by the ESM and CommonJS runs: each passes in the modules it loaded its own way. */
export function runCrossEntryCheck(modules) {
  const { assert, createElement, renderToString, asyncPod, onCancel, useAsyncPod } = modules;
  const { origin, reducerPod, rocketStateReduxDevTools } = modules;
  const receivedReasons = [];
  const fetchForever = () => {
    onCancel((reason) => receivedReasons.push(reason));
    return new Promise(() => {});
  };

  // A pod created by the React entry, cancelled through a function registered with the async entry
  let hookPod;
  function Posts() {
    hookPod = useAsyncPod(fetchForever);
    return null;
  }
  renderToString(createElement(Posts));
  hookPod.fetch();
  hookPod.cancel();
  assert.equal(receivedReasons.length, 1, 'the hook pod called the registered cancel function');
  assert.equal(receivedReasons[0].cancelled, true);

  // And the reason objects are the very same ones a plain asyncPod hands out
  const plainPod = asyncPod(fetchForever);
  plainPod.refetch();
  plainPod.cancel();
  assert.equal(receivedReasons[1], receivedReasons[0], 'both entries share the reason objects');

  checkOriginAcrossEntries({ assert, origin, asyncPod, reducerPod, rocketStateReduxDevTools });
}

/**
 * `origin()` comes from the core entry, and the async, reducer and devtools entries
 * must all recognise what it returns. That too needs one shared copy of a module.
 */
function checkOriginAcrossEntries(modules) {
  const { assert, origin, asyncPod, reducerPod, rocketStateReduxDevTools } = modules;
  const sentTypes = [];
  globalThis.__REDUX_DEVTOOLS_EXTENSION__ = {
    connect: () => ({ init() {}, send: (action) => sentTypes.push(action.type) }),
  };
  rocketStateReduxDevTools.enable();
  try {
    const receivedArguments = [];
    const search$ = asyncPod(
      (...fetcherArguments) => {
        receivedArguments.push(fetcherArguments);
        return new Promise(() => {});
      },
      { identify: 'Search' },
    );
    search$.fetch('rockets', origin('SearchBox'));
    assert.deepEqual(receivedArguments, [['rockets']], 'the origin is not a fetcher argument');

    const counter$ = reducerPod((count) => count + 1, 0, { identify: 'Counter' });
    counter$.dispatch((type) => ({ type: type.INCREMENT }), origin('Toolbar'));

    assert.deepEqual(sentTypes, [
      'asyncPod/Search [origin] SearchBox',
      'reducerPod/Counter [origin] Toolbar',
    ]);
  } finally {
    rocketStateReduxDevTools.disable();
    delete globalThis.__REDUX_DEVTOOLS_EXTENSION__;
  }
}
