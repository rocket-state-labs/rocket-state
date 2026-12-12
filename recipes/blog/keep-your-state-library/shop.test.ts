import { readFileSync } from 'node:fs';
import { afterAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { releaseOfSource } from '../../../docs/scripts/blog-release.mjs';

/**
 * What "Keep Your State Library. Give Your AI Superpowers." says of its capture holds, and these
 * files are the ones the capture ran: one click in the app with no pods is a Redux event and a
 * Zustand event; in the app with a pod, the click "Move to cart" is four events in the order the
 * code ran them, the pod's with an origin and the adapters' with an action; and the stores end
 * where the article says. Run as a production build would, so nothing reports anywhere.
 */
interface Event {
  type: string;
  origin?: string;
  action?: { type: string };
  triggeredBy?: string[];
  changes?: Array<{ path: string; before?: unknown; after?: unknown }>;
}

interface Call {
  tool: string;
  result: {
    events?: Event[];
    matches?: Array<{ path: string }>;
    labels?: Array<{ label: string; source: string }>;
  };
}

interface Run {
  app: string;
  calls: Call[];
}

const readHere = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const capture = JSON.parse(
  readHere(
    '../../../docs/.vitepress/theme/blog/articles/keep-your-state-library/captured/capture.json',
  ),
) as { capturedWith: { release: string }; runs: Record<'adapters' | 'pod', Run> };

const callsOf = (run: Run, tool: string) => run.calls.filter((call) => call.tool === tool);
const waitsOf = (run: Run) =>
  callsOf(run, 'wait_for_event').map((call) => call.result.events ?? []);

describe('the capture the article reads', () => {
  it('was made with the release whose source this is', () => {
    expect(capture.capturedWith.release).toBe(releaseOfSource());
  });

  it('reads one click in the app with no pods as a Redux event and a Zustand event', () => {
    const [events] = waitsOf(capture.runs.adapters);
    expect(events.map((event) => [event.type, event.action?.type])).toEqual([
      ['redux/Shop', 'cart/added'],
      ['zustand/Ui', 'cart/opened'],
    ]);
    expect(events[0].changes).toEqual([
      { path: 'Shop.cart.items[0]', after: 'fuel-cell' },
      { path: 'Shop.cart.total', before: 0, after: 40 },
    ]);
  });

  it('reads "Save for later" as the pod with its origin, then the reaction it woke', () => {
    const [events] = waitsOf(capture.runs.pod);
    expect(events.map((event) => event.type)).toEqual([
      'pod/SavedForLater',
      'satellite/Saved badge',
    ]);
    expect(events[0].origin).toBe('SaveForLaterButton');
    expect(events[0].changes).toEqual([{ path: 'SavedForLater', after: { items: ['fuel-cell'] } }]);
    expect(events[1].triggeredBy).toEqual(['SavedForLater.items']);
  });

  it('reads "Move to cart" as four events in the order the code ran them', () => {
    const [, events] = waitsOf(capture.runs.pod);
    expect(events.map((event) => event.type)).toEqual([
      'pod/SavedForLater',
      'satellite/Saved badge',
      'redux/Shop',
      'zustand/Ui',
    ]);
    expect(events[0].origin).toBe('MoveToCartButton');
    expect(events[0].changes).toEqual([{ path: 'SavedForLater.items[0]', before: 'fuel-cell' }]);
    // Only the pod's write names who made it; the adapters' events name an action
    expect(events[2].origin).toBeUndefined();
    expect(events[3].origin).toBeUndefined();
    expect(events[2].action?.type).toBe('cart/added');
    expect(events[3].action?.type).toBe('cart/opened');
  });

  it('finds the item in the pod between the clicks, and in Redux after them', () => {
    const found = callsOf(capture.runs.pod, 'find_in_state').map((call) =>
      call.result.matches?.map((match) => match.path),
    );
    expect(found).toEqual([['SavedForLater.items[0]'], ['Shop.cart.items[0]']]);
  });

  it('lists the two stores before any write, and the pod with them at the end', () => {
    const statuses = callsOf(capture.runs.pod, 'status');
    const labelsOf = (call: Call) =>
      call.result.labels?.map(({ label, source }) => `${label} ${source}`).sort();
    expect(labelsOf(statuses[0])).toEqual(['Shop redux', 'Ui zustand']);
    expect(labelsOf(statuses[statuses.length - 1])).toEqual([
      'SavedForLater pod',
      'Shop redux',
      'Ui zustand',
    ]);
  });
});

describe('the shop of the article', () => {
  const environment = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';

  beforeEach(() => {
    vi.resetModules();
  });

  afterAll(() => {
    process.env.NODE_ENV = environment;
  });

  it('puts the item in the Redux cart and opens the Zustand drawer on "Add to cart"', async () => {
    expect(capture.runs.adapters.app).toMatch(/\/shop-adapters-only\.ts$/);
    const app = await import('./shop-adapters-only.ts');
    const { shop } = await import('./shop.ts');
    const { ui } = await import('./ui.ts');
    app.clickAddToCart();
    expect(shop.getState().cart).toEqual({ items: ['fuel-cell'], total: 40 });
    expect(ui.getState().cartOpen).toBe(true);
  });

  it('moves the item from the pod to the Redux cart, and keeps the badge current', async () => {
    expect(capture.runs.pod.app).toMatch(/\/shop-with-pod\.ts$/);
    const app = await import('./shop-with-pod.ts');
    const { saved$, badge } = await import('./saved.ts');
    const { shop } = await import('./shop.ts');
    app.clickSaveForLater();
    expect(saved$.items.get()).toEqual(['fuel-cell']);
    expect(badge.count).toBe(1);
    app.clickMoveToCart();
    expect(saved$.items.get()).toEqual([]);
    expect(badge.count).toBe(0);
    expect(shop.getState().cart).toEqual({ items: ['fuel-cell'], total: 40 });
  });
});
