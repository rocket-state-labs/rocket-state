import { runInNewContext } from 'node:vm';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { launchPods, origin, pod, restorePods, satellite } from '../src';
import { rocketStateReduxDevTools } from '../src/devtools';
import { toWireJson } from '../src/devtools/wireJson';
import type { WireBatch } from '../src/mcp/wire';
import { reducerPod } from '../src/reducer';
import type { McpOptions } from '../src/types';

interface SentRequest {
  url: string;
  contentType: string;
  batch: WireBatch;
}

type FakeResponse = { ok: boolean } | Error;

/** Stands in for `fetch`: remembers every request, and answers as `respond` says (ok by default). */
function captureRequests(respond: (requestNumber: number) => FakeResponse = () => ({ ok: true })) {
  const requests: SentRequest[] = [];
  vi.stubGlobal(
    'fetch',
    async (url: string, init: { body: string; headers: Record<string, string> }) => {
      requests.push({
        url,
        contentType: init.headers['Content-Type'],
        batch: JSON.parse(init.body) as WireBatch,
      });
      const response = respond(requests.length);
      if (response instanceof Error) {
        throw response;
      }
      return response;
    },
  );
  return requests;
}

/** Lets the requests queued so far leave, and their answers arrive. */
const untilSent = () => new Promise((resolve) => setTimeout(resolve, 0));

/** Long enough for the request that is made a second after one that did not arrive. */
const untilRetried = () => new Promise((resolve) => setTimeout(resolve, 1050));

function installExtension() {
  const sentTypes: string[] = [];
  (globalThis as Record<string, unknown>).__REDUX_DEVTOOLS_EXTENSION__ = {
    connect: () => ({
      init: () => {},
      send: (action: { type: string }) => sentTypes.push(action.type),
    }),
  };
  return sentTypes;
}

describe('rocketStateReduxDevTools.enable({ mcp })', () => {
  afterEach(() => {
    rocketStateReduxDevTools.disable();
    vi.unstubAllGlobals();
    delete (globalThis as Record<string, unknown>).__REDUX_DEVTOOLS_EXTENSION__;
    restorePods();
  });

  describe('where it sends', () => {
    it('reports without the browser extension, to this machine and the default port', async () => {
      const requests = captureRequests();
      rocketStateReduxDevTools.enable({ mcp: {} });
      const cart$ = pod({ items: 0 }, { identify: 'Cart' });

      cart$.items.set(1);
      await untilSent();

      expect(rocketStateReduxDevTools.isEnabled()).toBe(true);
      expect(requests.map((request) => request.url)).toEqual(['http://127.0.0.1:7717/events']);
    });

    it('sends to the host and port it was given', async () => {
      const requests = captureRequests();
      rocketStateReduxDevTools.enable({ mcp: { host: '192.168.1.20', port: 4242 } });

      pod(0, { identify: 'Count' }).set(1);
      await untilSent();

      expect(requests[0].url).toBe('http://192.168.1.20:4242/events');
    });

    for (const host of ['::1', '[::1]']) {
      it(`writes the IPv6 address ${host} in brackets, as an address needs it`, async () => {
        const requests = captureRequests();
        rocketStateReduxDevTools.enable({ mcp: { host, port: 4242 } });

        pod(0, { identify: 'Count' }).set(1);
        await untilSent();

        expect(requests[0].url).toBe('http://[::1]:4242/events');
        rocketStateReduxDevTools.disable();
      });
    }

    it('sends plain text, which a browser lets through without asking the server first', async () => {
      const requests = captureRequests();
      rocketStateReduxDevTools.enable({ mcp: {} });

      pod(0, { identify: 'Count' }).set(1);
      await untilSent();

      expect(requests[0].contentType).toBe('text/plain');
    });

    it('reports to the extension and to the server when both are there', async () => {
      const requests = captureRequests();
      const sentToExtension = installExtension();
      rocketStateReduxDevTools.enable({ mcp: {} });

      pod(0, { identify: 'Count' }).set(1);
      await untilSent();

      expect(sentToExtension).toEqual(['pod/Count']);
      expect(requests[0].batch.events.map((event) => event.identify)).toEqual(['Count']);
    });

    it('stays off with neither an extension nor an mcp option', () => {
      captureRequests();

      rocketStateReduxDevTools.enable();

      expect(rocketStateReduxDevTools.isEnabled()).toBe(false);
    });

    it('sends nothing after disable()', async () => {
      const requests = captureRequests();
      rocketStateReduxDevTools.enable({ mcp: {} });
      const count$ = pod(0, { identify: 'Count' });
      count$.set(1);
      await untilSent();

      rocketStateReduxDevTools.disable();
      count$.set(2);
      await untilSent();

      expect(rocketStateReduxDevTools.isEnabled()).toBe(false);
      expect(requests).toHaveLength(1);
    });
  });

  describe('what a request holds', () => {
    it('holds every report of one launch, numbered from 1', async () => {
      const requests = captureRequests();
      rocketStateReduxDevTools.enable({ mcp: {} });
      const cart$ = pod({ items: 0 }, { identify: 'Cart' });
      const user$ = pod({ name: 'Ada' }, { identify: 'User' });

      launchPods(() => {
        cart$.items.set(1);
        user$.name.set('Grace');
      });
      await untilSent();

      expect(requests).toHaveLength(1);
      expect(requests[0].batch.first).toBe(1);
      expect(requests[0].batch.events.map((event) => [event.source, event.identify])).toEqual([
        ['pod', 'Cart'],
        ['pod', 'User'],
      ]);
    });

    it('goes on counting in the next request', async () => {
      const requests = captureRequests();
      rocketStateReduxDevTools.enable({ mcp: {} });
      const count$ = pod(0, { identify: 'Count' });
      launchPods(() => {
        count$.set(1);
        count$.set(2);
      });
      await untilSent();

      count$.set(3);
      await untilSent();

      expect(requests.map((request) => request.batch.first)).toEqual([1, 3]);
    });

    it('holds the value, the origin, what triggered a reaction, and a dispatched action', async () => {
      const requests = captureRequests();
      rocketStateReduxDevTools.enable({ mcp: {} });
      const cart$ = pod({ items: 0 }, { identify: 'Cart' });
      const counter$ = reducerPod(
        (state: { count: number }, action: { type: 'add' }) =>
          action.type === 'add' ? { count: state.count + 1 } : state,
        { count: 0 },
        { identify: 'Counter' },
      );
      const [stop] = satellite(
        () => {
          cart$.items.get();
        },
        { identify: 'Watcher' },
      );
      await untilSent();
      requests.length = 0;

      cart$.items.set(2, origin('AddButton'));
      counter$.dispatch((type) => ({ type: type.add }));
      await untilSent();
      stop();

      const events = requests.flatMap((request) => request.batch.events);
      expect(events.map(({ at: _at, ...event }) => event)).toEqual([
        { source: 'pod', identify: 'Cart', value: { items: 2 }, origin: 'AddButton' },
        { source: 'satellite', identify: 'Watcher', triggeredBy: ['Cart.items'] },
        { source: 'reducerPod', identify: 'Counter', value: { count: 1 }, action: { type: 'add' } },
      ]);
      expect(events.every((event) => typeof event.at === 'number')).toBe(true);
    });

    it('names the session, with what the developer asked for', async () => {
      const requests = captureRequests();
      rocketStateReduxDevTools.enable({ name: 'Shop', mcp: { lru: 50, only: ['Cart'] } });

      pod(0, { identify: 'Cart' }).set(1);
      await untilSent();

      const session = requests[0].batch.session;
      expect(session).toMatchObject({ name: 'Shop', lru: 50, only: ['Cart'] });
      expect(typeof session.id).toBe('string');
      expect(typeof session.startedAt).toBe('number');
    });

    it('gives every enable() another session', async () => {
      const requests = captureRequests();
      const count$ = pod(0, { identify: 'Count' });
      rocketStateReduxDevTools.enable({ mcp: {} });
      count$.set(1);
      await untilSent();
      rocketStateReduxDevTools.disable();

      rocketStateReduxDevTools.enable({ mcp: {} });
      count$.set(2);
      await untilSent();

      expect(requests[1].batch.session.id).not.toBe(requests[0].batch.session.id);
      expect(requests[1].batch.first).toBe(1);
    });
  });

  describe('the whole state', () => {
    it('goes with the first request, and not with the ones after it', async () => {
      const requests = captureRequests();
      rocketStateReduxDevTools.enable({ mcp: {} });
      const count$ = pod(0, { identify: 'Count' });
      count$.set(1);
      await untilSent();

      count$.set(2);
      await untilSent();

      expect(requests[0].batch.state).toEqual({ Count: 1 });
      expect(requests[1].batch.state).toBeUndefined();
    });

    it('writes a pod that holds undefined as the same tag in a report and in the whole state', async () => {
      const requests = captureRequests((requestNumber) =>
        requestNumber === 2 ? new Error('connection refused') : { ok: true },
      );
      rocketStateReduxDevTools.enable({ mcp: {} });
      const draft$ = pod<string | undefined>('note', { identify: 'Draft' });
      const empty$ = pod<string | null>('note', { identify: 'Empty' });
      draft$.set(undefined);
      empty$.set(null);
      await untilSent();

      const other$ = pod(0, { identify: 'Other' });
      other$.set(1);
      await untilSent();
      // The request after the one that found no server carries the whole state
      other$.set(2);
      await untilRetried();

      const undefinedTag = { __type: 'Undefined' };
      const [firstEvent] = requests[0].batch.events;
      expect(firstEvent.value).toEqual(undefinedTag);
      expect(requests[0].batch.state).toEqual({ Draft: undefinedTag, Empty: null });
      expect(requests).toHaveLength(3);
      expect(requests[2].batch.state).toEqual({ Draft: undefinedTag, Empty: null, Other: 2 });
    });

    it('leaves the value out of a report that has none', async () => {
      const requests = captureRequests();
      rocketStateReduxDevTools.enable({ mcp: {} });
      const count$ = pod(0, { identify: 'Count' });
      satellite(
        () => {
          count$.get();
        },
        { identify: 'Watch' },
      );
      await untilSent();

      const [satelliteEvent] = requests[0].batch.events;
      expect(satelliteEvent.source).toBe('satellite');
      expect('value' in satelliteEvent).toBe(false);
      expect('action' in satelliteEvent).toBe(false);
    });

    it('goes again with the request after one that found no server', async () => {
      const requests = captureRequests((requestNumber) =>
        requestNumber === 2 ? new Error('connection refused') : { ok: true },
      );
      rocketStateReduxDevTools.enable({ mcp: {} });
      const count$ = pod(0, { identify: 'Count' });
      const other$ = pod('a', { identify: 'Other' });
      count$.set(1);
      await untilSent();
      other$.set('b');
      await untilSent();

      count$.set(2);
      await untilSent();
      // Not at once: a browser prints every failed request, so the next one waits a second
      expect(requests).toHaveLength(2);
      await untilRetried();

      expect(requests[2].batch.state).toEqual({ Count: 2, Other: 'b' });
      // The number says that one report in between never arrived
      expect(requests[2].batch.first).toBe(3);
    });

    it('goes with the request that was waiting behind one that did not arrive', async () => {
      // The second request stays on its way until the test lets it fail
      let failSecondRequest: (reason: Error) => void = () => {};
      const requests: WireBatch[] = [];
      vi.stubGlobal('fetch', (_url: string, init: { body: string }) => {
        requests.push(JSON.parse(init.body) as WireBatch);
        if (requests.length === 2) {
          return new Promise((_resolve, reject) => {
            failSecondRequest = reject;
          });
        }
        return Promise.resolve({ ok: true });
      });
      rocketStateReduxDevTools.enable({ mcp: {} });
      const stock$ = pod(0, { identify: 'Stock' });
      const picked$ = pod(0, { identify: 'Picked' });
      await untilSent();

      stock$.set(12);
      await untilSent();
      // Reported while the request for `Stock` is still on its way
      picked$.set(3);
      await untilSent();
      expect(requests).toHaveLength(2);
      failSecondRequest(new Error('connection reset'));
      await untilRetried();

      // What the request that failed had reported is in the state of the next one
      expect(requests[2].state).toEqual({ Stock: 12, Picked: 3 });
      expect(requests[2].events.map((event) => event.identify)).toEqual(['Picked']);
      expect(requests[2].first).toBe(2);
    });

    it('sends what was reported while it waited as one request', async () => {
      const requests = captureRequests((requestNumber) =>
        requestNumber === 1 ? new Error('connection refused') : { ok: true },
      );
      rocketStateReduxDevTools.enable({ mcp: {} });
      const count$ = pod(0, { identify: 'Count' });
      count$.set(1);
      await untilSent();

      count$.set(2);
      await untilSent();
      count$.set(3);
      await untilSent();
      await untilRetried();

      expect(requests).toHaveLength(2);
      expect(requests[1].batch.first).toBe(2);
      expect(requests[1].batch.events.map((event) => event.value)).toEqual([2, 3]);
      expect(requests[1].batch.state).toEqual({ Count: 3 });
    });

    it('lets go of the oldest reports when more than a hundred wait', async () => {
      const requests = captureRequests((requestNumber) =>
        requestNumber === 1 ? new Error('connection refused') : { ok: true },
      );
      rocketStateReduxDevTools.enable({ mcp: {} });
      const count$ = pod(0, { identify: 'Count' });
      count$.set(1);
      await untilSent();

      for (let value = 2; value <= 151; value += 1) {
        count$.set(value);
        await Promise.resolve();
      }
      await untilRetried();

      expect(requests[1].batch.events).toHaveLength(100);
      expect(requests[1].batch.first).toBe(52);
      expect(requests[1].batch.state).toEqual({ Count: 151 });
    });

    it('lets go of the oldest reports of one launch made right after a request that did not arrive', async () => {
      const requests = captureRequests((requestNumber) =>
        requestNumber === 1 ? new Error('connection refused') : { ok: true },
      );
      rocketStateReduxDevTools.enable({ mcp: {} });
      const count$ = pod(0, { identify: 'Count' });
      count$.set(1);
      await untilSent();

      // (One launch, before anything has waited for the retry)
      launchPods(() => {
        for (let value = 2; value <= 151; value += 1) {
          count$.set(value);
        }
      });
      await untilRetried();

      expect(requests[1].batch.events).toHaveLength(100);
      expect(requests[1].batch.first).toBe(52);
      expect(requests[1].batch.state).toEqual({ Count: 151 });
    });

    it('lets go of the oldest reports made while a request that then fails was on its way', async () => {
      let failSecondRequest: (reason: Error) => void = () => {};
      const requests: WireBatch[] = [];
      vi.stubGlobal('fetch', (_url: string, init: { body: string }) => {
        requests.push(JSON.parse(init.body) as WireBatch);
        if (requests.length === 2) {
          return new Promise((_resolve, reject) => {
            failSecondRequest = reject;
          });
        }
        return Promise.resolve({ ok: true });
      });
      rocketStateReduxDevTools.enable({ mcp: {} });
      const count$ = pod(0, { identify: 'Count' });
      await untilSent();
      count$.set(1);
      await untilSent();

      for (let value = 2; value <= 151; value += 1) {
        count$.set(value);
        await Promise.resolve();
      }
      failSecondRequest(new Error('connection reset'));
      await untilRetried();

      expect(requests[2].events).toHaveLength(100);
      expect(requests[2].first).toBe(52);
      expect(requests[2].state).toEqual({ Count: 151 });
    });

    it('sends every report of a long launch while the server answers', async () => {
      const requests = captureRequests();
      rocketStateReduxDevTools.enable({ mcp: {} });
      const count$ = pod(0, { identify: 'Count' });
      count$.set(1);
      await untilSent();

      launchPods(() => {
        for (let value = 2; value <= 151; value += 1) {
          count$.set(value);
        }
      });
      await untilSent();

      expect(requests[1].batch.events).toHaveLength(150);
    });

    it('waits twice as long after a second request that did not arrive, and no longer', async () => {
      const requests = captureRequests(() => new Error('connection refused'));
      rocketStateReduxDevTools.enable({ mcp: {} });
      const count$ = pod(0, { identify: 'Count' });
      count$.set(1);
      await untilSent();
      count$.set(2);
      await untilRetried();
      expect(requests).toHaveLength(2);

      count$.set(3);
      await untilRetried();
      expect(requests).toHaveLength(2);
      await untilRetried();

      expect(requests).toHaveLength(3);
    });

    it('sends nothing that was waiting once it is disabled', async () => {
      const requests = captureRequests(() => new Error('connection refused'));
      rocketStateReduxDevTools.enable({ mcp: {} });
      const count$ = pod(0, { identify: 'Count' });
      count$.set(1);
      await untilSent();
      count$.set(2);
      await untilSent();

      rocketStateReduxDevTools.disable();
      await untilRetried();

      expect(requests).toHaveLength(1);
    });

    it('goes again with the request after one the server refused', async () => {
      const requests = captureRequests((requestNumber) => ({ ok: requestNumber !== 1 }));
      rocketStateReduxDevTools.enable({ mcp: {} });
      const count$ = pod(0, { identify: 'Count' });
      count$.set(1);
      await untilSent();

      count$.set(2);
      await untilRetried();

      expect(requests[1].batch.state).toEqual({ Count: 2 });
    });

    it('keeps a write working where there is no fetch at all', async () => {
      vi.stubGlobal('fetch', undefined);
      rocketStateReduxDevTools.enable({ mcp: {} });
      const count$ = pod(0, { identify: 'Count' });

      count$.set(1);
      await untilSent();

      expect(count$.get()).toBe(1);
    });
  });

  describe('only and except', () => {
    function reportThreeThings() {
      const cart$ = pod({ items: 0 }, { identify: 'Cart' });
      const user$ = pod({ name: 'Ada' }, { identify: 'User' });
      const theme$ = pod('light', { identify: 'Theme' });
      cart$.items.set(1);
      user$.name.set('Grace', origin('ProfileForm'));
      theme$.set('dark');
    }

    it('only: sends what carries one of the labels or origins, and nothing else', async () => {
      const requests = captureRequests();
      rocketStateReduxDevTools.enable({ mcp: { only: ['Cart', 'ProfileForm'] } });

      reportThreeThings();
      await untilSent();

      const events = requests.flatMap((request) => request.batch.events);
      expect(events.map((event) => event.identify)).toEqual(['Cart', 'User']);
      // The state is what was reported: the pod that was filtered out is not in it
      expect(requests[0].batch.state).toEqual({ Cart: { items: 1 }, User: { name: 'Grace' } });
    });

    it('except: sends everything but what carries one of the labels or origins', async () => {
      const requests = captureRequests();
      rocketStateReduxDevTools.enable({ mcp: { except: ['Cart', 'ProfileForm'] } });

      reportThreeThings();
      await untilSent();

      const events = requests.flatMap((request) => request.batch.events);
      expect(events.map((event) => event.identify)).toEqual(['Theme']);
    });

    it('throws for both together, and connects nothing', () => {
      captureRequests();
      const both = { only: ['Cart'], except: ['User'] } as unknown as McpOptions;

      expect(() => rocketStateReduxDevTools.enable({ mcp: both })).toThrow(
        'Rocket State: mcp takes "only" or "except", not both',
      );
      expect(rocketStateReduxDevTools.isEnabled()).toBe(false);
    });
  });
});

describe('toWireJson()', () => {
  const roundTrip = (value: unknown): unknown => JSON.parse(toWireJson({ value })).value;

  it('leaves plain JSON values as they are', () => {
    const value = { name: 'Ada', tags: ['a', 'b'], count: 2, done: false, nothing: null };

    expect(roundTrip(value)).toEqual(value);
  });

  it('writes a Map, a Set, a Date and an Error of another realm with their type', () => {
    const value = runInNewContext(`({
      amounts: new Map([['bolts', 12]]),
      reserved: new Set(['nuts']),
      updated: new Date(5),
      failure: new RangeError('out of stock'),
    })`) as unknown;

    expect(roundTrip(value)).toEqual({
      amounts: { __type: 'Map', value: [['bolts', 12]] },
      reserved: { __type: 'Set', value: ['nuts'] },
      updated: { __type: 'Date', value: '1970-01-01T00:00:00.005Z' },
      failure: { __type: 'Error', value: 'RangeError: out of stock' },
    });
  });

  it('writes a Map that names itself (Symbol.toStringTag) as a Map', () => {
    const inventory = new Map([['bolts', 12]]);
    Object.defineProperty(inventory, Symbol.toStringTag, { value: 'Warehouse inventory' });

    expect(roundTrip(inventory)).toEqual({ __type: 'Map', value: [['bolts', 12]] });
  });

  it('writes a Map, a Set and a Date with their type', () => {
    const value = { byId: new Map([[1, 'one']]), seen: new Set(['a']), when: new Date(5) };

    expect(roundTrip(value)).toEqual({
      byId: { __type: 'Map', value: [[1, 'one']] },
      seen: { __type: 'Set', value: ['a'] },
      when: { __type: 'Date', value: '1970-01-01T00:00:00.005Z' },
    });
  });

  it('writes what JSON has no form for: BigInt, function, symbol, NaN and Infinity', () => {
    const value = {
      big: 10n,
      run: function save() {},
      mark: Symbol('mark'),
      notANumber: NaN,
      endless: -Infinity,
    };

    expect(roundTrip(value)).toEqual({
      big: { __type: 'BigInt', value: '10' },
      run: { __type: 'Function', value: 'save' },
      mark: { __type: 'Symbol', value: 'mark' },
      notANumber: { __type: 'Number', value: 'NaN' },
      endless: { __type: 'Number', value: '-Infinity' },
    });
  });

  it('writes an Error with its name and message', () => {
    expect(roundTrip(new TypeError('no'))).toEqual({ __type: 'Error', value: 'TypeError: no' });
  });

  it('marks the place where a value contains itself', () => {
    const loop: { name: string; self?: unknown } = { name: 'loop' };
    loop.self = loop;

    expect(roundTrip(loop)).toEqual({ name: 'loop', self: { __type: 'Circular' } });
  });

  it('marks the place where a value contains itself through a Map', () => {
    const holder: { byId: Map<number, unknown> } = { byId: new Map() };
    holder.byId.set(1, holder);

    expect(roundTrip(holder)).toEqual({
      byId: { __type: 'Map', value: [[1, { __type: 'Circular' }]] },
    });
  });

  it('writes an object that appears twice, without containing itself, twice', () => {
    const shared = { id: 1 };

    expect(roundTrip({ first: shared, second: shared, list: [shared] })).toEqual({
      first: { id: 1 },
      second: { id: 1 },
      list: [{ id: 1 }],
    });
  });
});
