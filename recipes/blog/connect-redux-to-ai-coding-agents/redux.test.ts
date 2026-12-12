import { readFileSync } from 'node:fs';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { releaseOfSource } from '../../../docs/scripts/blog-release.mjs';

/**
 * What "How to Connect Redux to Claude Code, Cursor and Other AI Coding Agents" says of its
 * capture holds, and these files are the ones the capture ran: the cart's one event with its
 * payload and changes; a token under a key redacted, a bare token sent until a sanitizer drops
 * it; a reporter before a refusing middleware reporting what no reducer received; a thunk that is
 * no event and a reducer that changes its state in place; the warning for two stores under one
 * label; and a minified production bundle that holds none of the package. The apps themselves
 * are run as a production build would run them, so nothing reports anywhere.
 */
interface Event {
  type: string;
  action?: { type: string; payload?: unknown; productId?: string };
  changes?: Array<{ path: string; before?: unknown; after?: unknown }>;
  changedInPlace?: boolean;
}

interface Call {
  tool: string;
  args: Record<string, unknown>;
  result: { events?: Event[]; labels?: Array<{ label: string; events: number }>; hint?: string };
}

interface Run {
  app: string;
  screen: string[];
  calls: Call[];
}

const readHere = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const capture = JSON.parse(
  readHere(
    '../../../docs/.vitepress/theme/blog/articles/connect-redux-to-ai-coding-agents/captured/capture.json',
  ),
) as { capturedWith: { release: string }; runs: Record<string, Run> };

const callsOf = (run: Run, tool: string) => run.calls.filter((call) => call.tool === tool);
const eventsOf = (call: Call) => call.result.events ?? [];

describe('the capture the article reads', () => {
  it('was made with the release whose source this is', () => {
    expect(capture.capturedWith.release).toBe(releaseOfSource());
  });

  it('lists the store with one event before any action', () => {
    const [status] = callsOf(capture.runs.cart, 'status');
    expect(status.result.labels).toMatchObject([{ label: 'Shop', events: 1 }]);
  });

  it('reads cart/added with its payload and the two paths it changed', () => {
    const [event] = eventsOf(callsOf(capture.runs.cart, 'wait_for_event')[0]);
    expect(event.type).toBe('redux/Shop');
    expect(event.action).toEqual({ type: 'cart/added', payload: { id: 'fuel-cell', price: 40 } });
    expect(event.changes).toEqual([
      { path: 'Shop.cart.items[0]', after: { id: 'fuel-cell', price: 40 } },
      { path: 'Shop.cart.total', before: 0, after: 40 },
    ]);
  });

  it('redacts a token under a key, sends a bare token, and drops it with a sanitizer', () => {
    const actions = callsOf(capture.runs.secrets, 'wait_for_event').map(
      (call) => eventsOf(call)[0].action,
    );
    expect(actions[0]).toEqual({
      type: 'session/signedIn',
      payload: { user: 'ada', accessToken: { __type: 'Redacted' } },
    });
    expect(actions[1]).toEqual({ type: 'session/tokenRefreshed', payload: 'synthetic-token-002' });
    expect(actions[3]).toEqual({ type: 'session/tokenRefreshed' });
  });

  it('reports a refused action with no changes when the reporter comes first, and nothing when it is last', () => {
    const [first, last] = callsOf(capture.runs.placement, 'list_events').map(eventsOf);
    expect(first.map((event) => [event.action?.payload, event.changes === undefined])).toEqual([
      ['fuel-cell', false],
      ['antenna', true],
    ]);
    expect(last.map((event) => event.action?.payload)).toEqual(['fuel-cell']);
  });

  it('reads a thunk as the one action it dispatched, and a change in place as such', () => {
    const [thunked, inPlace] = callsOf(capture.runs.legacy, 'wait_for_event').map((call) =>
      eventsOf(call),
    );
    expect(thunked.map((event) => event.action?.type)).toEqual(['ADD_TO_CART']);
    expect(thunked[0].changes).toEqual([
      { path: 'Shop.cart.addedIds[0]', after: 'rocket' },
      { path: 'Shop.inventory.stock.rocket', before: 2, after: 1 },
    ]);
    expect(inPlace[0].changedInPlace).toBe(true);
    expect(callsOf(capture.runs.legacy, 'get_event')[0].result.hint).toMatch(/mutated in place/);
  });

  it('warns when two stores are reported under one label', () => {
    expect(capture.runs.twoStores.screen[0]).toMatch(
      /^Rocket State: two stores are reported as "Shop"/,
    );
  });

  it('finds none of the package in the minified production bundle', () => {
    const [development, , minified] = capture.runs.production.screen.map((line) =>
      JSON.parse(line),
    );
    expect(development).toMatchObject({
      mode: 'development',
      mentionsReporter: true,
      mentionsServerAddress: true,
    });
    expect(minified).toMatchObject({
      mode: 'production',
      minify: true,
      mentionsReporter: false,
      mentionsSwitch: false,
      mentionsPackage: false,
    });
  });
});

describe('the stores of the article', () => {
  const environment = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';

  beforeEach(() => {
    vi.resetModules();
  });

  afterAll(() => {
    process.env.NODE_ENV = environment;
  });

  it('adds to the cart', async () => {
    const app = await import('./main.ts');
    const { store } = await import('./store.ts');
    app.addToCart('fuel-cell', 40);
    expect(store.getState().cart).toEqual({ items: [{ id: 'fuel-cell', price: 40 }], total: 40 });
  });

  it('refuses the second item in both orders', async () => {
    const { added, reporterFirst, reporterLast } = await import('./placement.ts');
    for (const store of [reporterFirst, reporterLast]) {
      store.dispatch(added('fuel-cell'));
      store.dispatch(added('antenna'));
      expect(store.getState().cart.items).toEqual(['fuel-cell']);
    }
  });

  it('runs the thunk, which takes one from the stock', async () => {
    const { addToCart, store } = await import('./legacy-store.ts');
    store.dispatch(addToCart('rocket'));
    expect(store.getState()).toEqual({
      cart: { addedIds: ['rocket'] },
      inventory: { stock: { rocket: 1 } },
    });
  });
});
