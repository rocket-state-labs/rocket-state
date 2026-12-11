/**
 * Which releases of each library are supported: the one place to change them.
 *
 * - `minimum`: the oldest release that is tested. Older ones are never selected.
 * - `excluded`: releases that are never tested, each with the reason (a broken publish, a
 *   release the library itself withdrew). A release that fails and is not to be supported goes
 *   here; until it does, the daily check tests it again every day.
 * - `pinned`: the releases run on every pull request. `ci.yml` lists the same versions in its
 *   `react` and `adapters` matrices, and `tests/compatibility.workflows.test.ts` fails when the
 *   two differ.
 *
 * Every version is written exactly as npm publishes it.
 */
import type { LineId } from './lines.ts';

export interface SupportedVersions {
  minimum: string;
  excluded: Readonly<Record<string, string>>;
  pinned: readonly string[];
}

const VALTIO_ES_MODULES_CANNOT_LOAD =
  'Its ES module build imports names from proxy-compare 2.0.1, which is CommonJS only: ' +
  'Node cannot import `valtio/vanilla` from it';

export const SUPPORTED_VERSIONS: Readonly<Record<LineId, SupportedVersions>> = {
  react: {
    minimum: '16.8.0',
    excluded: {},
    pinned: ['16.8.0', '17.0.2', '18.3.1', '19.0.0'],
  },

  // Each minimum is the oldest release from which every later one passes the adapter's
  // tests: every release from it up was run, one by one.
  redux: {
    minimum: '1.0.0',
    excluded: {},
    pinned: ['1.0.0', '2.0.0', '3.7.2', '4.2.1', '5.0.1'],
  },
  'redux-toolkit': {
    minimum: '1.0.3',
    excluded: {},
    pinned: ['1.0.3', '1.9.7', '2.16.0'],
  },
  zustand: {
    minimum: '0.0.1',
    excluded: {
      '1.0.5': 'Published without its files: `main` names a file the package does not hold',
    },
    // (4.2.0, the first release with the `storage` option, alone hydrates from synchronous
    // storage after the store is created)
    pinned: ['0.0.1', '0.2.2', '1.0.7', '2.2.4', '3.7.2', '4.2.0', '4.5.7', '5.1.0'],
  },
  mobx: {
    minimum: '6.0.0',
    excluded: {},
    // (7.0.0 and 7.0.1: the ES module build reads `process.env.NODE_ENV` at every call)
    pinned: ['6.0.0', '6.16.1', '7.0.0', '7.0.1', '7.1.8'],
  },
  valtio: {
    minimum: '1.0.0',
    excluded: {
      '1.1.1': VALTIO_ES_MODULES_CANNOT_LOAD,
      '1.1.2': VALTIO_ES_MODULES_CANNOT_LOAD,
      '1.1.3': VALTIO_ES_MODULES_CANNOT_LOAD,
      '1.2.0': VALTIO_ES_MODULES_CANNOT_LOAD,
    },
    pinned: ['1.0.0', '1.13.2', '2.3.2'],
  },
  jotai: {
    minimum: '2.0.0',
    excluded: {},
    // (2.0.0 and 2.8.4: the first and last release that write a `status` on an async atom's
    // promise; 2.7.2 and 2.8.4, the first and last that run `onUnmount` again for a second
    // call of the same unsubscribe. 2.9.0 and 2.9.3: the first and last release that hand an
    // async atom one promise for all its requests)
    pinned: ['2.0.0', '2.7.2', '2.8.4', '2.9.0', '2.9.3', '2.20.3', '3.1.0'],
  },
  // (Run on React 18, which the adapter's test file loads for Recoil whatever `react` is)
  recoil: {
    minimum: '0.0.11',
    excluded: {},
    pinned: ['0.0.11', '0.7.7'],
  },

  'legend-state-2': {
    minimum: '1.2.0',
    excluded: {},
    // (2.0.0 alone: `persistObservable()` returns `[observable, syncState]`. 2.0.3 and 2.1.2:
    // the first and last release that call a remote plugin's `get` apart from the plugin)
    pinned: ['1.2.0', '1.11.3', '2.0.0', '2.0.3', '2.1.2', '2.1.15'],
  },
  'legend-state-3': {
    minimum: '3.0.0-alpha.35',
    excluded: {},
    // (3.0.0-alpha.35 and 3.0.0-beta.0: the first and last release that set `error` for a
    // failed save only when retries are asked for)
    pinned: ['3.0.0-alpha.35', '3.0.0-beta.0', '3.0.0-beta.48', '3.0.0-next.1'],
  },

  // (5.14.0 is the first release whose `system.inspect()` returns a subscription; XState 4
  // has no inspection API of this kind and is not served)
  xstate: {
    minimum: '5.0.0',
    excluded: {},
    pinned: ['5.0.0', '5.13.2', '5.14.0', '5.33.5'],
  },
  // (2.2.0 is the first release with `store.inspect()`, 3.0.0 the first with
  // `createStore({ context, on })`, 4.0.0 the first that sends `@xstate.transition`)
  'xstate-store': {
    minimum: '1.0.0',
    excluded: {
      '3.17.4':
        'Published broken: `dist/xstate-store.cjs.mjs` imports `./dist/xstate-store.cjs.js`, ' +
        'a file the package does not hold, so Node cannot import it',
    },
    pinned: ['1.0.0', '2.0.0', '2.2.0', '2.6.2', '3.0.0', '3.17.5', '4.0.0', '4.3.0'],
  },

  // 4.13.0: a failed try's action carries its count and error, and the state keeps the
  // reason. 5.85.2: a cancelled fetch is put back with a `setState`, no longer an `error`
  // action (5.85.1 is the last of those); from 5.85.6 that happens inside the cancelling call
  'tanstack-query': {
    minimum: '4.0.0',
    excluded: {
      '4.39.0':
        'Published with its type declarations only: `build/lib` holds no JavaScript, and `main` ' +
        'names a file the package does not hold',
      '5.94.4':
        'Published without its build: the package holds `src/` and no `build/`, which `main` and ' +
        '`exports` name',
    },
    pinned: ['4.0.0', '4.13.0', '4.44.0', '5.0.0', '5.85.1', '5.85.2', '5.85.6', '5.108.7'],
  },
};
