import { afterEach, describe, expect, it, vi } from 'vitest';
import { rocketStateMcp } from '../src/adapters';
import { EventStore } from '../src/mcp/eventStore';
import { callTool } from '../src/mcp/tools';
import type { WireBatch } from '../src/mcp/wire';
import { StageReader } from '../docs/.vitepress/theme/hub/stage/stageReader';
import { createValtioShop } from '../docs/.vitepress/theme/libraries/valtio/valtioShop';

// (The shop imports the adapter as an app does; here that name is the adapter's source)
vi.mock('rocket-state/adapters/valtio', () => import('../src/adapters/valtio/index'));

/**
 * The live stage of Valtio's pages runs `createValtioShop()` in a worker, and draws what an
 * agent reads of it with the stage's reader. These run the very same shop against the real
 * server's store, press every button, and expect the reader to show what the server holds,
 * and the shop to do what its page says each button does.
 */

const stops: Array<() => void> = [];

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

/** Hands every request the session makes to the real server's store and to the stage's reader. */
function receiveInBoth() {
  const server = new EventStore(4242);
  const reader = new StageReader(4242);
  const bodies: string[] = [];
  vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
    bodies.push(init.body);
    const batch = JSON.parse(init.body) as WireBatch;
    const wantsState = server.receive(batch);
    reader.receive(batch);
    return { ok: !wantsState, status: wantsState ? 409 : 204 };
  });
  return { server, reader, bodies };
}

const afterTurn = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

function startShop() {
  rocketStateMcp.enable({ name: 'Orbit Supply' });
  const app = createValtioShop(() => {});
  stops.push(() => app.stop());
  return app;
}

describe("Valtio's live stage", () => {
  it('shows what the server holds, event for event, after every button', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    const { server, reader } = receiveInBoth();
    const app = startShop();
    await vi.advanceTimersByTimeAsync(0);
    for (const control of app.controls) {
      app.act(control.id);
      await vi.advanceTimersByTimeAsync(0);
    }
    // (The coupon's check answers later: its settling is a report of its own)
    await vi.advanceTimersByTimeAsync(1000);

    const listed = await callTool(server, 'list_events', { detail: 'changes', limit: 100 });
    expect(reader.readEvents()).toEqual(listed.events);
    // (So that the comparison is of something: the promise, the set and the redacted token)
    expect(JSON.stringify(listed.events)).toContain('"__type":"Promise"');
    expect(JSON.stringify(listed.events)).toContain('"__type":"Set"');
    expect(JSON.stringify(listed.events)).toContain('"percentOff":10');
  });

  it('makes one event of the two writes of an added item, with the getter beside them', async () => {
    const { reader } = receiveInBoth();
    const app = startShop();
    await afterTurn();
    app.act('fuel');
    await afterTurn();

    expect(reader.readEvents().pop()).toMatchObject({
      type: 'valtio/Shop',
      changes: [
        { path: 'Shop.cart.items[0]', after: 'fuel-cell' },
        { path: 'Shop.cart.total', before: 0, after: 40 },
        { path: 'Shop.itemCount', before: 0, after: 1 },
      ],
    });
  });

  it('shows the coupon as a promise, then as what it settled to', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout'] });
    const { reader } = receiveInBoth();
    const app = startShop();
    await vi.advanceTimersByTimeAsync(0);
    app.act('coupon');
    await vi.advanceTimersByTimeAsync(0);
    const pending = reader.readEvents().pop();
    await vi.advanceTimersByTimeAsync(1000);

    expect(pending).toMatchObject({
      changes: [{ path: 'Shop.coupon', before: null, after: { __type: 'Promise' } }],
    });
    expect(reader.readEvents().pop()).toMatchObject({
      changes: [
        {
          path: 'Shop.coupon',
          before: { __type: 'Promise' },
          after: { code: 'ORBIT10', percentOff: 10 },
        },
      ],
    });
    expect(app.readView()).toContainEqual({ name: 'Coupon', value: 'ORBIT10, 10% off' });
  });

  it('sends the token redacted, and makes no event of a write inside the ref()', async () => {
    const { reader, bodies } = receiveInBoth();
    const app = startShop();
    await afterTurn();
    app.act('signIn');
    await afterTurn();
    const eventCount = reader.readEvents().length;
    app.act('zoom');
    await afterTurn();

    expect(bodies.join('')).not.toContain('tok_4f9c2e71');
    expect(reader.readEvents()).toHaveLength(eventCount);
    expect(app.readView()).toContainEqual({ name: 'Preview zoom', value: '2×' });
  });

  it('reports the saved set as a Set, added to and taken from', async () => {
    const { reader } = receiveInBoth();
    const app = startShop();
    await afterTurn();
    app.act('save');
    await afterTurn();
    app.act('save');
    await afterTurn();

    expect(reader.readEvents().slice(-2)).toMatchObject([
      { changes: [{ path: 'Shop.saved', after: { __type: 'Set', value: ['heat-shield'] } }] },
      { changes: [{ path: 'Shop.saved', after: { __type: 'Set', value: [] } }] },
    ]);
  });
});
