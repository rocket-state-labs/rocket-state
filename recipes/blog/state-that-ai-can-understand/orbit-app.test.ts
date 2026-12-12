import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { releaseOfSource } from '../../../docs/scripts/blog-release.mjs';

/**
 * What "We Didn't Need Another State Management Library" says of its capture holds, and the app
 * is the one the capture ran: one click on "Save for later" reported a pod write with the origin
 * it was given, a computed pod and a satellite with what woke each, and last the Valtio store's
 * one event, with the paths that changed and no action or origin. Run as a production build
 * would, so nothing reports anywhere.
 */
interface Event {
  type: string;
  origin?: string;
  action?: unknown;
  triggeredBy?: string[];
  changes?: Array<{ path: string; before?: unknown; after?: unknown }>;
}

const readHere = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const capture = JSON.parse(
  readHere(
    '../../../docs/.vitepress/theme/blog/articles/state-that-ai-can-understand/captured/capture.json',
  ),
) as {
  capturedWith: { release: string };
  runs: Record<
    string,
    { app: string; calls: Array<{ tool: string; result: { events?: Event[] } }> }
  >;
};
const run = capture.runs['save-for-later'];
const events = run.calls.find((call) => call.tool === 'wait_for_event')?.result.events ?? [];

describe('the capture the article reads', () => {
  it('was made with the release whose source this is', () => {
    expect(capture.capturedWith.release).toBe(releaseOfSource());
  });

  it('has the four events of one click, the Valtio store last', () => {
    expect(events.map((event) => event.type)).toEqual([
      'pod/Saved',
      'computedPod/Saved total',
      'satellite/Saved badge',
      'valtio/Cart',
    ]);
  });

  it('names the origin passed to the pod, and what woke each reaction', () => {
    expect(events[0].origin).toBe('SaveForLaterButton');
    expect(events[1].triggeredBy).toEqual(['Saved.items']);
    expect(events[2].triggeredBy).toEqual(['Saved total']);
    expect(events[1].changes).toEqual([{ path: 'Saved total', before: 25, after: 65 }]);
  });

  it('lists the two paths of the Valtio store, with no action and no origin', () => {
    const cart = events[3];
    expect(cart.changes?.map((change) => change.path)).toEqual(['Cart.items[0]', 'Cart.total']);
    expect(cart.action).toBeUndefined();
    expect(cart.origin).toBeUndefined();
  });
});

describe('the app of the article', () => {
  it('moves an item from the cart to the saved list', async () => {
    expect(run.app).toMatch(/\/orbit-app\.mjs$/);
    const environment = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    const app = await import('./orbit-app.mjs');
    process.env.NODE_ENV = environment;
    const fuelCell = { id: 'fuel-cell', price: 40 };
    app.addToCart(fuelCell);
    app.saveForLater(fuelCell);
    expect(app.cart.items).toEqual([]);
    expect(app.cart.total).toBe(0);
    expect(app.saved$.items.get()).toEqual([fuelCell]);
  });
});
