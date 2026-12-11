import { describe, it, expect, vi, afterEach } from 'vitest';
import { proxy, ref } from 'valtio/vanilla';
import { rocketStateMcp } from '../src/adapters';
import { reportValtioProxy } from '../src/adapters/valtio';
import { isValtio1Between } from './adapters.valtio.release';
import { captureRequests, sentEvents, untilSent } from './helpers/mcpRequests';

/**
 * What the adapter reports of the values Valtio treats in a way of its own: a getter, a
 * `ref()`, a `proxySet()` and a `proxyMap()`.
 */

/**
 * `valtio/utils`, or nothing where it cannot be loaded: it also holds Valtio's React
 * helpers, and so imports what React 16.8 and 17, which this suite runs on too, do not
 * have. The adapter itself imports `valtio/vanilla` alone.
 */
const valtioUtils = (await import('valtio/utils').catch(
  () => ({}),
)) as typeof import('valtio/utils');

/** `proxySet()` came to `valtio/utils` in 1.2.9, and `proxyMap()` in 1.2.10. */
const hasProxySet = 'proxySet' in valtioUtils;
const hasProxyMap = 'proxyMap' in valtioUtils;

/**
 * Valtio 1.2.9 to 1.7.2 give a `proxySet()` and a `proxyMap()` a `toJSON()` that returns
 * `{}`: every JSON of them is an empty object, Valtio's own and the report's alike.
 */
const writesCollectionsAsEmptyObjects = isValtio1Between('1.2.9', '1.7.2');

/** Lets Valtio tell its subscribers of the mutations made so far, then sends. */
const afterThisTurn = untilSent;

/** What every test connected, ended in `afterEach`. */
const stops: Array<() => void> = [];

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
});

/** What the requests reported, value by value. */
function reportedValues(requests: Parameters<typeof sentEvents>[0]): unknown[] {
  return sentEvents(requests).map((event) => event.value);
}

describe('reportValtioProxy, with values Valtio treats in a way of its own', () => {
  it('reports a getter as the value it gives', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const counter = proxy({
      count: 1,
      get double() {
        return this.count * 2;
      },
    });
    stops.push(reportValtioProxy(counter, { identify: 'Counter' }));
    counter.count = 5;
    await afterThisTurn();

    expect(reportedValues(requests)).toEqual([
      { count: 1, double: 2 },
      { count: 5, double: 10 },
    ]);
  });

  it('writes a `ref()` value as it is when a change is reported: a change inside it is not one', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const settings = proxy({ theme: 'light', canvas: ref({ width: 100 }) });
    stops.push(reportValtioProxy(settings, { identify: 'Settings' }));
    settings.canvas.width = 200;
    await afterThisTurn();
    settings.theme = 'dark';
    await afterThisTurn();

    expect(reportedValues(requests)).toEqual([
      { theme: 'light', canvas: { width: 100 } },
      { theme: 'dark', canvas: { width: 200 } },
    ]);
  });
});

describe.runIf(hasProxySet)('reportValtioProxy, with a `proxySet()`', () => {
  it.skipIf(writesCollectionsAsEmptyObjects)('writes it as a Set', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const library = proxy({ tags: valtioUtils.proxySet(['sf']) });
    stops.push(reportValtioProxy(library, { identify: 'Library' }));
    library.tags.add('classic');
    await afterThisTurn();

    expect(reportedValues(requests)).toEqual([
      { tags: { __type: 'Set', value: ['sf'] } },
      { tags: { __type: 'Set', value: ['sf', 'classic'] } },
    ]);
  });

  it.runIf(writesCollectionsAsEmptyObjects)(
    'writes it as `{}`, as Valtio 1.2.9 to 1.7.2 write it, and reports its changes',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const library = proxy({ tags: valtioUtils.proxySet(['sf']) });
      stops.push(reportValtioProxy(library, { identify: 'Library' }));
      library.tags.add('classic');
      await afterThisTurn();

      expect(reportedValues(requests)).toEqual([{ tags: {} }, { tags: {} }]);
    },
  );
});

describe.runIf(hasProxyMap)('reportValtioProxy, with a `proxyMap()`', () => {
  it.skipIf(writesCollectionsAsEmptyObjects)('writes it as a Map', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const library = proxy({ ratings: valtioUtils.proxyMap([['dune', 5]]) });
    stops.push(reportValtioProxy(library, { identify: 'Library' }));
    library.ratings.set('emma', 4);
    await afterThisTurn();

    expect(reportedValues(requests)).toEqual([
      { ratings: { __type: 'Map', value: [['dune', 5]] } },
      {
        ratings: {
          __type: 'Map',
          value: [
            ['dune', 5],
            ['emma', 4],
          ],
        },
      },
    ]);
  });

  it.skipIf(writesCollectionsAsEmptyObjects)(
    'reports it as a Map when it is reported on its own',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const ratings = valtioUtils.proxyMap([['dune', 5]]);
      stops.push(reportValtioProxy(ratings, { identify: 'Ratings' }));
      ratings.delete('dune');
      await afterThisTurn();

      expect(reportedValues(requests)).toEqual([
        { __type: 'Map', value: [['dune', 5]] },
        { __type: 'Map', value: [] },
      ]);
    },
  );

  it.runIf(writesCollectionsAsEmptyObjects)(
    'writes it as `{}`, as Valtio 1.2.10 to 1.7.2 write it, and reports its changes',
    async () => {
      const requests = captureRequests();
      rocketStateMcp.enable();
      const ratings = valtioUtils.proxyMap([['dune', 5]]);
      stops.push(reportValtioProxy(ratings, { identify: 'Ratings' }));
      ratings.delete('dune');
      await afterThisTurn();

      expect(reportedValues(requests)).toEqual([{}, {}]);
    },
  );
});
