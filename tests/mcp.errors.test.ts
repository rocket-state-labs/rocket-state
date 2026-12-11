import { describe, it, expect } from 'vitest';
import { EventStore } from '../src/mcp/eventStore';
import { callTool } from '../src/mcp/tools';
import type { WireEvent } from '../src/mcp/wire';

/**
 * What the server makes of the two signals an app sends beside its state: an event that
 * carries an error (something threw), and a store's report that its state is the same
 * object as before the action (`sameObject`).
 */

const SESSION = { id: 'session-1', name: 'Shop', startedAt: 0 };

/** A store that receives each list of events as one batch, numbered on from the last. */
function createStore() {
  const store = new EventStore(0);
  let nextNumber = 1;
  const receive = (events: WireEvent[]) => {
    store.receive({ session: SESSION, first: nextNumber, events });
    nextNumber += events.length;
  };
  return { store, receive };
}

const CART_CONNECTED: WireEvent = {
  at: 1,
  source: 'redux',
  identify: 'Shop',
  value: { cart: { items: [] } },
};
const ADD_FAILED: WireEvent = {
  at: 2,
  source: 'redux',
  identify: 'Shop',
  action: { type: 'cart/added' },
  error: 'TypeError: Cannot read properties of undefined',
};
const UNCAUGHT: WireEvent = {
  at: 3,
  source: 'error',
  identify: 'uncaught',
  action: { message: 'boom', name: 'Error', source: 'app.js:12' },
  error: 'Error: boom',
};

/** A store whose cart held nothing, whose `cart/added` threw, and then an uncaught error. */
function createStoreWithErrors() {
  const { store, receive } = createStore();
  receive([CART_CONNECTED, ADD_FAILED, UNCAUGHT]);
  return { store, receive };
}

async function typesOf(store: EventStore, toolArguments: Record<string, unknown>) {
  const listed = await callTool(store, 'list_events', toolArguments);
  return (listed.events as Array<{ type: string }>).map((event) => event.type);
}

describe('an event that carries an error', () => {
  it('is stored, and changes nothing of the state of its label', async () => {
    const { store } = createStoreWithErrors();

    expect((await callTool(store, 'get_state', {})).state).toEqual({
      Shop: { cart: { items: [] } },
    });
    expect(store.events.map((event) => event.changes)).toEqual([
      [{ path: 'Shop', after: { cart: { items: [] } } }],
      [],
      [],
    ]);
  });

  it('is listed with its error and its action', async () => {
    const { store } = createStoreWithErrors();
    const listed = await callTool(store, 'list_events', {});

    expect((listed.events as unknown[]).slice(1)).toEqual([
      {
        id: 2,
        msSinceSessionStart: 2,
        type: 'redux/Shop',
        action: { type: 'cart/added' },
        error: 'TypeError: Cannot read properties of undefined',
      },
      {
        id: 3,
        msSinceSessionStart: 3,
        type: 'error/uncaught',
        action: { message: 'boom', name: 'Error', source: 'app.js:12' },
        error: 'Error: boom',
      },
    ]);
  });

  it('is shown in full by get_event with its error', async () => {
    const { store } = createStoreWithErrors();

    expect(await callTool(store, 'get_event', { id: 3 })).toMatchObject({
      type: 'error/uncaught',
      error: 'Error: boom',
    });
  });

  it('shows a long error cut, saying by how much', async () => {
    const { store, receive } = createStore();
    receive([{ ...UNCAUGHT, error: `Error: ${'x'.repeat(400)}` }]);
    const shown = (await callTool(store, 'get_event', { id: 1 })).error as string;

    expect(shown).toMatch(/… \(\+107 characters\)$/);
  });

  it('does not count as an event of its label in status, nor make an ended label live', async () => {
    const { store, receive } = createStore();
    receive([CART_CONNECTED, { at: 2, source: 'redux', identify: 'Shop', ended: true }]);
    receive([ADD_FAILED]);
    const status = await callTool(store, 'status', {});

    expect(status.labels).toEqual([
      expect.objectContaining({ label: 'Shop', events: 2, ended: expect.any(String) }),
    ]);
  });

  it('is counted by status, which names the latest', async () => {
    const { store } = createStoreWithErrors();

    expect(await callTool(store, 'status', {})).toMatchObject({
      errorEvents: 2,
      latestError: { id: 3, type: 'error/uncaught', error: 'Error: boom' },
    });
  });

  it('is counted by status as none while no event carries one', async () => {
    const { store, receive } = createStore();
    receive([CART_CONNECTED]);
    const status = await callTool(store, 'status', {});

    expect(status.errorEvents).toBe(0);
    expect(status).not.toHaveProperty('latestError');
  });
});

describe('the filter of events that carry an error', () => {
  it('takes every event that carries one, of a label or of the source error', async () => {
    const { store } = createStoreWithErrors();

    expect(await typesOf(store, { error: true })).toEqual(['redux/Shop', 'error/uncaught']);
  });

  it('takes the errors of no label with source "error"', async () => {
    const { store } = createStoreWithErrors();

    expect(await typesOf(store, { source: 'error' })).toEqual(['error/uncaught']);
  });

  it('leaves them out under except', async () => {
    const { store } = createStoreWithErrors();
    const listed = await callTool(store, 'list_events', { except: { error: true } });

    expect((listed.events as Array<{ id: number }>).map((event) => event.id)).toEqual([1]);
  });

  it('is met with the other filters together', async () => {
    const { store } = createStoreWithErrors();

    expect(await typesOf(store, { error: true, label: 'Shop' })).toEqual(['redux/Shop']);
  });

  it('wakes wait_for_event when something throws', async () => {
    const { store, receive } = createStore();
    receive([CART_CONNECTED]);
    const waiting = callTool(store, 'wait_for_event', { since: '1-1', error: true });
    receive([{ ...CART_CONNECTED, at: 2, value: { cart: { items: [1] } } }, ADD_FAILED]);

    expect(((await waiting).events as Array<{ id: number }>).map((event) => event.id)).toEqual([3]);
  });

  it('is refused with any value but true', async () => {
    const { store } = createStoreWithErrors();

    await expect(callTool(store, 'list_events', { error: false })).rejects.toThrow(
      '"error" can only be true: the events that carry an error',
    );
    await expect(
      callTool(store, 'list_events', { except: { error: 'TypeError' } }),
    ).rejects.toThrow('"except.error" can only be true');
  });
});

describe('a report that says its state is the same object as before', () => {
  const MUTATED: WireEvent = {
    at: 2,
    source: 'redux',
    identify: 'Shop',
    action: { type: 'cart/added' },
    value: { cart: { items: ['tea'] } },
    sameObject: true,
  };

  it('is marked changedInPlace when its content changed, in lists and in get_event', async () => {
    const { store, receive } = createStore();
    receive([CART_CONNECTED, MUTATED]);
    const listed = await callTool(store, 'list_events', {});

    expect((listed.events as unknown[])[1]).toMatchObject({
      changed: ['Shop.cart.items[0]'],
      changedInPlace: true,
    });
    expect(await callTool(store, 'get_event', { id: 2 })).toMatchObject({
      changedInPlace: true,
      hint: "The store's state is the same object as before the action, and its content changed: it was mutated in place, so subscribers that compare the object were not told.",
    });
  });

  it('is not marked when its content did not change: an action that changed nothing', async () => {
    const { store, receive } = createStore();
    receive([CART_CONNECTED, { ...MUTATED, value: CART_CONNECTED.value }]);
    const shown = await callTool(store, 'get_event', { id: 2 });

    expect(shown).not.toHaveProperty('changedInPlace');
    expect(shown).not.toHaveProperty('hint');
  });

  it('is not marked without sameObject, however its content changed', async () => {
    const { store, receive } = createStore();
    receive([CART_CONNECTED, { ...MUTATED, sameObject: undefined }]);

    expect(await callTool(store, 'get_event', { id: 2 })).not.toHaveProperty('changedInPlace');
  });

  it('is left out, with no action and no change, without being counted as a value made anew', async () => {
    const { store, receive } = createStore();
    receive([
      CART_CONNECTED,
      { at: 2, source: 'redux', identify: 'Shop', value: CART_CONNECTED.value, sameObject: true },
    ]);
    const status = await callTool(store, 'status', {});

    expect(store.events).toHaveLength(1);
    expect(status.unchangedReportsNotStored).toBe(1);
    expect(status.labels).toEqual([
      expect.not.objectContaining({ unchangedRepeats: expect.anything() }),
    ]);
  });

  it('counts a report of the same content without sameObject as a value made anew, as before', async () => {
    const { store, receive } = createStore();
    receive([
      CART_CONNECTED,
      { at: 2, source: 'redux', identify: 'Shop', value: CART_CONNECTED.value },
    ]);
    const status = await callTool(store, 'status', {});

    expect(status.labels).toEqual([
      expect.objectContaining({ unchangedRepeats: expect.any(String) }),
    ]);
  });
});
