import { afterEach, describe, expect, it, vi } from 'vitest';
import { createActor } from 'xstate';
import { rocketStateMcp } from '../src/adapters';
import { xstateInspector } from '../src/adapters/xstate';
import { EventStore } from '../src/mcp/eventStore';
import { callTool } from '../src/mcp/tools';
import type { WireBatch } from '../src/mcp/wire';
import {
  CHART_EDGES,
  CHART_STATES,
  INITIAL_STATE,
  NARROW_LAYOUT,
  WIDE_LAYOUT,
  edgeKey,
} from '../docs/.vitepress/theme/libraries/xstate/checkoutChart';
import { checkoutMachine } from '../docs/.vitepress/theme/libraries/xstate/checkoutMachine';
import { createMachineReading } from '../docs/.vitepress/theme/libraries/xstate/machineReading';

/**
 * XState's live stage draws its machine from data (`checkoutChart.ts`), not from the machine,
 * so that the page draws it without loading XState; and it reads what happened from the events
 * an agent reads (`machineReading.ts`). These run the stage's real machine with the real
 * inspector into the real server's store, and hold the drawing and its reading to what the
 * agent is told.
 */

type ListedEvent = {
  id: number;
  action?: { type: string };
  changes?: Array<{ path: string; before?: unknown; after?: unknown }>;
};

const stops: Array<() => void> = [];

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** The stage's actor, reported into a server's store, with fake timers for its charge and delay. */
function startStage() {
  vi.useFakeTimers();
  const server = new EventStore(7);
  vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
    const wantsState = server.receive(JSON.parse(init.body) as WireBatch);
    return { ok: !wantsState, status: wantsState ? 409 : 204 };
  });
  rocketStateMcp.enable({ name: 'Stage' });
  const inspect = xstateInspector({ identify: 'Checkout' });
  const checkout = createActor(checkoutMachine, { id: 'checkout', inspect }).start();
  stops.push(
    () => inspect.stopReporting(),
    () => checkout.stop(),
  );
  const settle = (milliseconds = 0) => vi.advanceTimersByTimeAsync(milliseconds);
  const listEvents = async () =>
    (await callTool(server, 'list_events', { detail: 'changes', limit: 100 }))
      .events as ListedEvent[];
  const readHandles = async () =>
    (await callTool(server, 'get_state', { path: 'Checkout.handles' })).state as string[];
  return { checkout, settle, listEvents, readHandles };
}

describe("the drawing of XState's stage", () => {
  it('lists, for each state, the event types the agent reads in handles', async () => {
    const { checkout, settle, readHandles } = startStage();
    const handlesIn: Record<string, string[]> = {};
    await settle();
    handlesIn.cart = await readHandles();
    checkout.send({ type: 'ADD', item: 'fuel-cell', price: 40 });
    checkout.send({ type: 'CHECKOUT', card: '0002', paymentToken: 'tok_test' });
    await settle();
    handlesIn.payment = await readHandles();
    await settle(1200);
    handlesIn.declined = await readHandles();
    await settle(3000);
    checkout.send({ type: 'CHECKOUT', card: '4242', paymentToken: 'tok_test' });
    await settle(1200);
    handlesIn.paid = await readHandles();

    for (const state of CHART_STATES) {
      expect(handlesIn[state.id], state.id).toEqual(state.handles);
    }
    expect(INITIAL_STATE).toBe('cart');
  });

  it('draws every transition an event took, and only those', async () => {
    const { checkout, settle, listEvents } = startStage();
    checkout.send({ type: 'ADD', item: 'fuel-cell', price: 40 });
    checkout.send({ type: 'CHECKOUT', card: '4242', paymentToken: 'tok_test' });
    checkout.send({ type: 'CANCEL' });
    checkout.send({ type: 'CHECKOUT', card: '0002', paymentToken: 'tok_test' });
    await settle(1200 + 3000);
    checkout.send({ type: 'CHECKOUT', card: '4242', paymentToken: 'tok_test' });
    await settle(1200);

    const taken = (await listEvents()).flatMap((event) => {
      const valueChange = event.changes?.find((change) => change.path === 'Checkout.value');
      return valueChange === undefined
        ? []
        : [{ from: valueChange.before, to: valueChange.after, eventType: event.action?.type }];
    });
    const drawn = CHART_EDGES.map(({ from, to, eventType }) => ({ from, to, eventType }));
    expect(new Set(taken.map((step) => JSON.stringify(step)))).toEqual(
      new Set(drawn.map((step) => JSON.stringify(step))),
    );
  });

  it('places every transition in both layouts', () => {
    for (const layout of [WIDE_LAYOUT, NARROW_LAYOUT]) {
      for (const edge of CHART_EDGES) {
        expect(layout.edges[edgeKey(edge.from, edge.to)]).toBeDefined();
      }
      expect(Object.keys(layout.boxes).sort()).toEqual(
        CHART_STATES.map((state) => state.id).sort(),
      );
    }
  });
});

describe("the reading of XState's stage", () => {
  it('reads each step from the events the agent reads', async () => {
    const { checkout, settle, listEvents } = startStage();
    const { reading, receive } = createMachineReading('Checkout', 'checkout');
    const kinds: string[] = [];
    const readNow = async () => {
      receive({ kind: 'read', events: (await listEvents()) as never });
      kinds.push(`${reading.step?.kind ?? ''} ${reading.current} ${reading.child}`);
    };
    await settle();
    await readNow();
    checkout.send({ type: 'CHECKOUT', card: '4242', paymentToken: 'tok_test' });
    await settle();
    await readNow();
    checkout.send({ type: 'CANCEL' });
    await settle();
    await readNow();
    checkout.send({ type: 'ADD', item: 'fuel-cell', price: 40 });
    await settle();
    await readNow();
    checkout.send({ type: 'CHECKOUT', card: '4242', paymentToken: 'tok_test' });
    await settle(1200);
    await readNow();
    checkout.send({ type: 'CLEAR' });
    await settle();
    await readNow();

    expect(kinds).toEqual([
      'start cart none',
      'refused cart none',
      'unhandled cart none',
      'inner cart none',
      'transition paid done',
      'notProcessed paid done',
    ]);
    expect(reading.status).toBe('done');
    expect(reading.step?.notProcessed).toBe('checkout is done');

    receive({ kind: 'ready' });
    expect(reading.current).toBe('cart');
    expect(reading.step).toBeUndefined();
  });
});
