import { describe, it, expect, vi, afterEach } from 'vitest';
import { launchPods, origin, pod, restorePods, satellite } from '../src';
import { rocketStateReduxDevTools } from '../src/devtools';
import { boundValue } from '../src/mcp/bounded';
import { readPath, splitPath } from '../src/mcp/paths';
import { findChanges } from '../src/mcp/changes';
import { EventStore } from '../src/mcp/eventStore';
import { callTool, ToolInputError } from '../src/mcp/tools';
import { pathStep, type WireBatch } from '../src/mcp/wire';

const SESSION = { id: 'session-1', name: 'Shop', startedAt: 1000 };

/** A store that holds one labelled pod, written once with `before` and once with `after`. */
function storeWithWrite(label: string, before: unknown, after: unknown): EventStore {
  const store = new EventStore(0);
  store.receive({
    session: SESSION,
    first: 1,
    events: [
      { at: 1001, source: 'pod', identify: label, value: before },
      { at: 1002, source: 'pod', identify: label, value: after },
    ],
  } satisfies WireBatch);
  return store;
}

async function readState(store: EventStore, path: string): Promise<unknown> {
  const result = await callTool(store, 'get_state', { path });
  return result.state;
}

/** Keys code cannot write after a dot, and keys that look like positions. */
const AWKWARD_KEYS = [
  'eu.west',
  'a b',
  '0x',
  '1.5',
  '',
  '__proto__',
  'say "hi"',
  'list[0]',
  'end]',
  'back\\slash',
  '0',
  '12',
  'café',
  'length',
];

describe('a path the MCP server writes reads back the value it names', () => {
  it.each(AWKWARD_KEYS)('for the key %j of an object', async (key) => {
    const before = JSON.parse(`{${JSON.stringify(key)}: 1, "eu": {"west": "nested"}}`);
    const after = JSON.parse(`{${JSON.stringify(key)}: 2, "eu": {"west": "nested"}}`);
    const store = storeWithWrite('Rollout', before, after);

    const event = await callTool(store, 'get_event', { id: 2 });
    const [change] = event.changes as Array<{ path: string; after: unknown }>;

    expect(change.after).toBe(2);
    expect(await readState(store, change.path)).toBe(2);
  });

  it('writes a key with a dot in brackets, and reads the nested field by the old spelling', async () => {
    const store = storeWithWrite(
      'Rollout',
      { 'eu.west': 1, eu: { west: 'nested' } },
      { 'eu.west': 2, eu: { west: 'nested' } },
    );

    const event = await callTool(store, 'get_event', { id: 2 });

    expect(event.changes).toEqual([{ path: 'Rollout["eu.west"]', before: 1, after: 2 }]);
    expect(await readState(store, 'Rollout.eu.west')).toBe('nested');
  });

  it('tells a position in a list from a key of an object that looks like one', async () => {
    const store = storeWithWrite(
      'Board',
      { columns: ['todo'], byIndex: { '0': 'first' } },
      { columns: ['doing'], byIndex: { '0': 'second' } },
    );

    const event = await callTool(store, 'get_event', { id: 2 });
    const paths = (event.changes as Array<{ path: string }>).map((change) => change.path);

    expect(paths).toEqual(['Board.columns[0]', 'Board.byIndex["0"]']);
    expect(await readState(store, paths[0])).toBe('doing');
    expect(await readState(store, paths[1])).toBe('second');
  });

  it('keeps the spellings the home page shows', async () => {
    const store = storeWithWrite(
      'Cart',
      { items: [{ name: 'rocket' }], total: 1 },
      { items: [{ name: 'shuttle' }], total: 2 },
    );

    const event = await callTool(store, 'get_event', { id: 2 });

    expect((event.changes as Array<{ path: string }>).map((change) => change.path)).toEqual([
      'Cart.items[0].name',
      'Cart.total',
    ]);
    expect(await readState(store, 'Cart.items.0.name')).toBe('shuttle');
  });

  it('reads a key inside a label that has dots of its own', async () => {
    const store = storeWithWrite('app.config', { 'a.b': 1 }, { 'a.b': 2 });

    expect(await readState(store, 'app.config["a.b"]')).toBe(2);
  });

  it('finds nothing at a path that is not written as one', async () => {
    const store = storeWithWrite('Rollout', { 'eu.west': 1 }, { 'eu.west': 2 });

    await expect(readState(store, 'Rollout["eu.west"')).rejects.toBeInstanceOf(ToolInputError);
    await expect(readState(store, 'Rollout["\\q"]')).rejects.toBeInstanceOf(ToolInputError);
    await expect(readState(store, 'Rollout[west]')).rejects.toBeInstanceOf(ToolInputError);
  });
});

describe('splitPath() and pathStep()', () => {
  it('split every spelling into its steps', () => {
    expect(splitPath('Cart.items[2].qty')).toEqual(['Cart', 'items', '2', 'qty']);
    expect(splitPath('.a..b')).toEqual(['a', 'b']);
    expect(splitPath('["a.b"]["say \\"hi\\""][3]')).toEqual(['a.b', 'say "hi"', '3']);
    expect(readPath({ a: { b: 1 } }, '[')).toEqual({ wasFound: false, value: undefined });
  });

  it('writes a position only for a list, and a name everywhere else', () => {
    expect(pathStep(0, [], '')).toBe('[0]');
    expect(pathStep('first', [], '')).toBe('.first');
    expect(pathStep('length', [], '')).toBe('.length');
    expect(pathStep('0', {}, '')).toBe('["0"]');
    expect(pathStep('$name_1', {}, '')).toBe('.$name_1');
  });

  it('writes the step in front of the path that follows it', () => {
    expect(pathStep(2, [], '.qty')).toBe('[2].qty');
    expect(pathStep('eu.west', {}, '[0]')).toBe('["eu.west"][0]');
  });
});

describe('the path of a pod the DevTools bridge names reads back its value', () => {
  afterEach(() => {
    rocketStateReduxDevTools.disable();
    vi.unstubAllGlobals();
    restorePods();
  });

  it('for every awkward key, through the bridge and the server together', async () => {
    const store = new EventStore(0);
    vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
      store.receive(JSON.parse(init.body));
      return { ok: true };
    });
    rocketStateReduxDevTools.enable({ mcp: {} });
    const initial = Object.fromEntries(AWKWARD_KEYS.map((key) => [key, 0]));
    const rollout$ = pod({ ...initial, rows: [{ 'eu.west': 0 }] }, { identify: 'Rollout' });
    const fields = AWKWARD_KEYS.filter((key) => key !== '__proto__' && key !== 'length');
    satellite(
      () => {
        for (const key of fields) {
          (rollout$ as unknown as Record<string, { get(): unknown }>)[key].get();
        }
        rollout$.rows[0]['eu.west'].get();
      },
      { identify: 'Rollout watcher' },
    );

    launchPods(() => {
      for (const key of fields) {
        (rollout$ as unknown as Record<string, { set(value: number): void }>)[key].set(7);
      }
      rollout$.rows[0]['eu.west'].set(7);
    });
    await new Promise((resolve) => setTimeout(resolve, 0));

    const watcher = store.events.filter((event) => event.identify === 'Rollout watcher');
    const triggers = watcher[watcher.length - 1].triggeredBy as string[];
    expect(triggers).toHaveLength(fields.length + 1);
    for (const trigger of triggers) {
      expect(await readState(store, trigger)).toBe(7);
    }
  });
});

describe('a tag the app sent is one value', () => {
  it('a changed Map is a change of the entry that changed, named as code reads it', () => {
    const before = { stock: { __type: 'Map', value: [['bolts', 1]] } };
    const after = { stock: { __type: 'Map', value: [['bolts', 2]] } };

    expect(findChanges('Warehouse', before, after).changes).toEqual([
      { path: 'Warehouse.stock.get("bolts")', before: 1, after: 2 },
    ]);
  });

  it('a changed Map whose keys no text names is one change at its own path', () => {
    const before = { stock: { __type: 'Map', value: [[{ sku: 'bolt' }, 1]] } };
    const after = { stock: { __type: 'Map', value: [[{ sku: 'bolt' }, 2]] } };

    expect(findChanges('Warehouse', before, after).changes).toEqual([
      { path: 'Warehouse.stock', before: before.stock, after: after.stock },
    ]);
  });

  it('a changed Set is one change at its own path', () => {
    const before = { tags: { __type: 'Set', value: ['red'] } };
    const after = { tags: { __type: 'Set', value: ['red', 'blue'] } };

    expect(findChanges('Board', before, after).changes).toEqual([
      { path: 'Board.tags', before: before.tags, after: after.tags },
    ]);
  });

  it('a tag written again with the same contents is no change', () => {
    const when = () => ({ updated: { __type: 'Date', value: '2026-11-29T00:00:00.000Z' } });

    expect(findChanges('Clock', when(), when()).changes).toEqual([]);
  });

  it('an app object with a __type field and a pod that holds undefined are told apart', () => {
    const imported = { __type: 'Object', value: ['Undefined', {}] };

    expect(findChanges('Import review', imported, { __type: 'Undefined' }).changes).toEqual([
      { path: 'Import review', before: imported, after: { __type: 'Undefined' } },
    ]);
  });

  it('shows what a tag holds without taking a level for it', () => {
    const value = { stock: { __type: 'Map', value: [['bolts', 1]] } };

    expect(boundValue(value, 1)).toEqual({ stock: { __type: 'Map', value: '[list of 1]' } });
    expect(boundValue({ __type: 'Undefined' }, 0)).toEqual({ __type: 'Undefined' });
  });
});

describe('after a report that never arrived, the next event shows only its own change', () => {
  afterEach(() => {
    rocketStateReduxDevTools.disable();
    vi.unstubAllGlobals();
    restorePods();
  });

  /** The bridge sending to a real store; the request whose first event has `dropOrigin` is lost. */
  function connectWithOneLostRequest(dropOrigin: string | undefined): EventStore {
    const store = new EventStore(0);
    let hasDropped = false;
    vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
      const body = JSON.parse(init.body) as WireBatch;
      if (dropOrigin !== undefined && !hasDropped && body.events[0]?.origin === dropOrigin) {
        hasDropped = true;
        throw new TypeError('the request did not arrive');
      }
      store.receive(body);
      return { ok: true };
    });
    rocketStateReduxDevTools.enable({ mcp: {} });
    return store;
  }

  async function printLabelsAfterReceivingBoxes(store: EventStore) {
    const packing$ = pod({ boxes: 0, labels: 0 }, { identify: 'Packing' });
    packing$.set({ boxes: 1, labels: 1 });
    await new Promise((resolve) => setTimeout(resolve, 0));
    packing$.boxes.set(2, origin('Receive boxes'));
    await new Promise((resolve) => setTimeout(resolve, 0));
    packing$.labels.set(2, origin('Print labels'));
    // (The request after one that did not arrive leaves a second later)
    await new Promise((resolve) => setTimeout(resolve, 1050));
    const printed = store.events.find((event) => event.origin === 'Print labels');
    return { printed, state: await readState(store, 'Packing') };
  }

  it('gives a lost change to no event', async () => {
    const store = connectWithOneLostRequest('Receive boxes');

    const { printed, state } = await printLabelsAfterReceivingBoxes(store);

    expect(state).toEqual({ boxes: 2, labels: 2 });
    expect(printed?.changes).toEqual([{ path: 'Packing.labels', before: 1, after: 2 }]);
    expect(store.missedCount).toBe(1);
  });

  it('changes nothing when every request arrives', async () => {
    const store = connectWithOneLostRequest(undefined);

    const { printed, state } = await printLabelsAfterReceivingBoxes(store);

    expect(state).toEqual({ boxes: 2, labels: 2 });
    expect(printed?.changes).toEqual([{ path: 'Packing.labels', before: 1, after: 2 }]);
  });
});
