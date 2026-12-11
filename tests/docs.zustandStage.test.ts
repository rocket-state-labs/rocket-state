import { afterEach, describe, expect, it, vi } from 'vitest';
import { createStore } from 'zustand/vanilla';
import { createJSONStorage, devtools, persist } from 'zustand/middleware';
import { rocketStateMcp } from '../src/adapters';
import { zustandReporter } from '../src/adapters/zustand';
import { EventStore } from '../src/mcp/eventStore';
import { callTool } from '../src/mcp/tools';
import type { WireBatch } from '../src/mcp/wire';
import { StageReader } from '../docs/.vitepress/theme/hub/stage/stageReader';
import { untilSent } from './helpers/mcpRequests';

/**
 * Zustand's live stage draws `origin`, which the shared stage does not (yet): these send the
 * requests of a store like the stage's, with `devtools`, `persist` and storage that answers
 * later, to the real server and to the stage's reader, and expect the same events from both,
 * the hydration's and the reset's origins among them. So the stage shows only what the server
 * would.
 */

const STARTING_NUMBER = 5211;

const stops: Array<() => void> = [];

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
});

function receiveInBoth() {
  const server = new EventStore(STARTING_NUMBER);
  const reader = new StageReader(STARTING_NUMBER);
  vi.stubGlobal('fetch', async (_url: string, init: { body: string }) => {
    const batch = JSON.parse(init.body) as WireBatch;
    const wantsState = server.receive(batch);
    reader.receive(batch);
    return { ok: !wantsState, status: wantsState ? 409 : 204 };
  });
  return { server, reader };
}

interface Shop {
  items: string[];
  coupon: string | null;
  add: (item: string) => void;
  applyCoupon: (code: string) => void;
  empty: () => void;
}

/** Storage that answers when the test says, with what it held when it was asked. */
function createSlowStorage(saved: Map<string, string>) {
  const answers: Array<() => void> = [];
  return {
    storage: {
      getItem(name: string): Promise<string | null> {
        const value = saved.get(name) ?? null;
        return new Promise((resolve) => answers.push(() => resolve(value)));
      },
      async setItem(name: string, value: string): Promise<void> {
        saved.set(name, value);
      },
      async removeItem(name: string): Promise<void> {
        saved.delete(name);
      },
    },
    async answer(): Promise<void> {
      answers.splice(0).forEach((answer) => answer());
      await new Promise((resolve) => setTimeout(resolve, 0));
    },
  };
}

describe("Zustand's live stage", () => {
  it('holds the events the server holds, their origins included', async () => {
    const { server, reader } = receiveInBoth();
    rocketStateMcp.enable({ name: 'Stage' });
    const saved = new Map([
      ['shop', JSON.stringify({ state: { items: ['antenna'] }, version: 0 })],
    ]);
    const slow = createSlowStorage(saved);
    const reporter = zustandReporter({ identify: 'Shop' });
    stops.push(reporter.stopReporting);
    const shop = createStore<Shop>()(
      devtools(
        persist(
          reporter((set, _get, store) => ({
            items: [],
            coupon: null,
            add: (item) => set((state) => ({ items: [...state.items, item] }), false, 'cart/add'),
            applyCoupon: (code) => set({ coupon: code }),
            empty: () => set(store.getInitialState(), true, 'cart/emptied'),
          })),
          { name: 'shop', storage: createJSONStorage(() => slow.storage) },
        ),
      ),
    );
    await untilSent();

    shop.getState().add('fuel-cell');
    await slow.answer();
    shop.getState().applyCoupon('ORBIT10');
    shop.getState().empty();
    await untilSent();

    const listed = await callTool(server, 'list_events', { detail: 'changes', limit: 100 });
    expect(reader.readEvents()).toEqual(listed.events);
    // (So that the comparison is of something: both origins, a name, and a write with none)
    const text = JSON.stringify(listed.events);
    expect(text).toContain('"origin":"persist"');
    expect(text).toContain('"origin":"reset"');
    expect(text).toContain('{"type":"cart/add"}');
    expect((listed.events as Array<{ action?: unknown; changes?: unknown[] }>)[3]).toMatchObject({
      changes: [{ path: 'Shop.coupon', before: null, after: 'ORBIT10' }],
    });
  });
});
