import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { releaseOfSource } from '../../../docs/scripts/blog-release.mjs';

/**
 * What "Rocket State vs. Redux Toolkit" says of its capture holds, and these files are the ones
 * the capture ran: the reporter names the action and the selector's count and no origin, the
 * reducer pod adds the origin and what woke the count and the badge, a plain pod names no action,
 * one session lists a Redux action and the pod's chain in order, and one dispatch runs twenty
 * selectors in React Redux and none in pods, with the same renders. The session is left off here.
 */
vi.mock('rocket-state/devtools', () => ({ rocketStateReduxDevTools: { enable: () => undefined } }));

interface Event {
  type: string;
  origin?: string;
  action?: { type: string; payload?: unknown };
  triggeredBy?: string[];
  changed?: string[];
  changes?: Array<{ path: string; before?: unknown; after?: unknown }>;
}

interface Run {
  app: string;
  screen: string[];
  calls: Array<{ tool: string; result: { events?: Event[] } }>;
}

const readHere = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const capture = JSON.parse(
  readHere(
    '../../../docs/.vitepress/theme/blog/articles/rocket-state-vs-redux-toolkit/captured/capture.json',
  ),
) as {
  capturedWith: { release: string };
  runs: Record<'redux' | 'pod' | 'plain' | 'both' | 'counts' | 'setting', Run>;
};
const eventsOf = (run: Run) =>
  run.calls.find((call) => call.tool === 'wait_for_event')?.result.events ?? [];
const antenna = { id: 'antenna', price: 15 };

describe('the capture the article reads', () => {
  it('was made with the release whose source this is', () => {
    expect(capture.capturedWith.release).toBe(releaseOfSource());
  });

  it('gives the Redux cart the action, its changes and the selector, and no origin', () => {
    const [store, selectors, ...rest] = eventsOf(capture.runs.redux);
    expect(store).toMatchObject({
      type: 'redux/Shop',
      action: { type: 'cart/added', payload: antenna },
    });
    expect(store.changes).toEqual([
      { path: 'Shop.cart.items[1]', after: antenna },
      { path: 'Shop.cart.total', before: 40, after: 55 },
    ]);
    expect(selectors).toMatchObject({
      type: 'redux/Shop selectors',
      action: { type: 'cart/added' },
    });
    expect(selectors.changes).toEqual([{ path: 'Shop selectors.itemCount', before: 1, after: 2 }]);
    expect(store.origin).toBeUndefined();
    expect(rest).toEqual([]);
  });

  it('gives the pod cart the same action with an origin, the count and the badge', () => {
    const [cart, count, badge, ...rest] = eventsOf(capture.runs.pod);
    expect(cart).toMatchObject({
      type: 'reducerPod/Cart',
      origin: 'AddButton',
      action: { type: 'cart/added' },
    });
    expect(count).toMatchObject({ type: 'computedPod/Item count', triggeredBy: ['Cart.items'] });
    expect(count.changes).toEqual([{ path: 'Item count', before: 1, after: 2 }]);
    expect(badge).toMatchObject({ type: 'satellite/Cart badge', triggeredBy: ['Item count'] });
    expect(rest).toEqual([]);
  });

  it('gives a plain pod an origin and no action, one event per write', () => {
    const events = eventsOf(capture.runs.plain);
    expect(events).toHaveLength(2);
    for (const event of events) {
      expect(event).toMatchObject({ type: 'pod/PlainCart', origin: 'AddButton' });
      expect(event.action).toBeUndefined();
    }
  });

  it('lists the Redux action and the pod chain in one session, in order', () => {
    expect(eventsOf(capture.runs.both).map((event) => event.type)).toEqual([
      'redux/Account',
      'reducerPod/Cart',
      'computedPod/Item count',
      'satellite/Cart badge',
    ]);
    expect(eventsOf(capture.runs.both)[0].action).toEqual({
      type: 'session/signedIn',
      payload: 'ada',
    });
  });

  it('runs twenty field selectors in React Redux and none in pods, with the same renders', () => {
    const [redux, pods, podsAsFunctions] = capture.runs.counts.screen.map((line) =>
      JSON.parse(line.split(' | ')[1]),
    );
    expect(redux).toEqual({ fieldReads: 20, fieldRenders: 0, countRenders: 1 });
    expect(pods).toEqual({ fieldReads: 0, fieldRenders: 0, countRenders: 1 });
    expect(podsAsFunctions).toEqual({ fieldReads: 0, fieldRenders: 0, countRenders: 1 });
  });
});

describe('the apps of the article', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('prints the counts the capture holds', async () => {
    const printed: string[] = [];
    vi.spyOn(console, 'log').mockImplementation((line: string) => printed.push(line));
    vi.resetModules();
    await import('./counts.tsx');
    expect(printed).toEqual(capture.runs.counts.screen);
  });

  it('runs the slice unchanged in the pod: the same state after the same actions', async () => {
    vi.resetModules();
    const { cart$, addToCart, badgeLog } = await import('./cartPod.ts');
    const { cartSlice, added } = await import('./cartSlice.ts');
    addToCart({ id: 'fuel-cell', price: 40 });
    addToCart(antenna);
    const reduced = [added({ id: 'fuel-cell', price: 40 }), added(antenna)].reduce(
      cartSlice.reducer,
      cartSlice.getInitialState(),
    );
    expect(cart$.get()).toEqual(reduced);
    expect(badgeLog).toEqual([0, 1, 2]);
  });

  it('read where the stored benchmark ran from the benchmark’s own file', () => {
    const { metadata } = JSON.parse(readHere('../../../benchmarks/krausest/results.json')) as {
      metadata: { machine: { cpu: string }; versions: Record<string, string> };
    };
    expect(capture.runs.setting.screen[0]).toContain(metadata.machine.cpu);
    expect(capture.runs.setting.screen[1]).toBe(
      `@reduxjs/toolkit | ${metadata.versions['@reduxjs/toolkit']}`,
    );
  });
});

describe('the lines the drawing quotes', () => {
  it('are lines of the files the capture ran', () => {
    const quoted = JSON.parse(
      readHere(
        '../../../docs/.vitepress/theme/blog/articles/rocket-state-vs-redux-toolkit/captured/code-lines.json',
      ),
    ) as {
      toolkit: Array<{ file: string; text: string }>;
      pods: Array<{ file: string; text: string }>;
    };
    // A statement the formatter broke over several lines is quoted on one
    const oneLine = (code: string) => code.replace(/\s+/g, ' ').replace(/,\s*([}\])])/g, ' $1');
    for (const line of [...quoted.toolkit, ...quoted.pods]) {
      expect(oneLine(readHere(`./${line.file}`)), line.text).toContain(line.text);
    }
  });
});
