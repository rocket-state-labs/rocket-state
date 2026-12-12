import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { releaseOfSource } from '../../../docs/scripts/blog-release.mjs';

/**
 * What "What Redux DevTools Would Look Like If It Were Designed for AI Agents" says of its capture
 * holds: the screen ends on the twice-discounted total, most actions after the first cursor were
 * heartbeats, the wait left them out and returned the coupon and the recalculation in the order
 * the reducers ran them, the cart filter left the four cart events, and the fix leaves the second
 * event with no changes. The stores are the files the capture ran; they print the same screen here.
 */
interface ReduxEvent {
  msSinceSessionStart: number;
  action?: { type: string };
  changes?: Array<{ path: string; before?: unknown; after?: unknown }>;
}

interface Run {
  app: string;
  screen: string[];
  calls: Array<{ tool: string; result: { events?: ReduxEvent[]; timedOut?: boolean } }>;
}

const readHere = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const capture = JSON.parse(
  readHere(
    '../../../docs/.vitepress/theme/blog/articles/redux-devtools-for-ai-agents/captured/capture.json',
  ),
) as { capturedWith: { release: string }; runs: Record<'bug' | 'fixed', Run> };

const resultsOf = (run: Run, tool: string) =>
  run.calls.filter((call) => call.tool === tool).map((call) => call.result);
const isHeartbeat = (event: ReduxEvent) => event.action?.type === 'ui/heartbeat';

describe('the capture the article reads', () => {
  it('was made with the release whose source this is', () => {
    expect(capture.capturedWith.release).toBe(releaseOfSource());
  });

  it('shows most actions after the first cursor being heartbeats, and four of the cart', () => {
    const [all, cart] = resultsOf(capture.runs.bug, 'list_events').map(
      (result) => result.events ?? [],
    );
    const heartbeats = all.filter(isHeartbeat).length;
    expect(heartbeats).toBeGreaterThan(all.length / 2);
    expect(all.length - heartbeats).toBe(4);
    expect(cart.map((event) => event.action?.type)).toEqual([
      'cart/added',
      'cart/added',
      'cart/couponApplied',
      'cart/totalsRecalculated',
    ]);
  });

  it('shows the wait returning the coupon, then the recalculation that takes it off again', () => {
    const [wait] = resultsOf(capture.runs.bug, 'wait_for_event');
    const [applied, recalculated] = wait.events ?? [];
    expect(wait.timedOut).toBe(false);
    expect(wait.events).toHaveLength(2);
    expect(applied.changes).toContainEqual({ path: 'Shop.cart.total', before: 40, after: 36 });
    expect(recalculated.action?.type).toBe('cart/totalsRecalculated');
    expect(recalculated.changes).toEqual([{ path: 'Shop.cart.total', before: 36, after: 32 }]);
    expect(recalculated.msSinceSessionStart).toBeGreaterThanOrEqual(applied.msSinceSessionStart);
  });

  it('shows the fix leaving the second event with no changes', () => {
    const [wait] = resultsOf(capture.runs.fixed, 'wait_for_event');
    expect(wait.events?.map((event) => event.action?.type)).toEqual([
      'cart/couponApplied',
      'cart/totalsRecalculated',
    ]);
    expect(wait.events?.[1].changes).toBeUndefined();
  });
});

describe('the shop of the article', () => {
  const environment = process.env.NODE_ENV;

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.resetModules();
    process.env.NODE_ENV = environment;
  });

  async function screenOf(app: string): Promise<string[]> {
    process.env.NODE_ENV = 'production';
    const printed: string[] = [];
    vi.spyOn(console, 'log').mockImplementation((line: string) => printed.push(line));
    vi.useFakeTimers();
    const { shop } = await import(app);
    const filled = shop.fillCart();
    await vi.advanceTimersByTimeAsync(1100);
    await filled;
    shop.applyCoupon();
    shop.stopHeartbeat();
    return printed;
  }

  it('ends on the twice-discounted total, as the capture says', async () => {
    expect(capture.runs.bug.app).toMatch(/\/shop-app\.mjs$/);
    expect(await screenOf('./shop-app.mjs')).toEqual(capture.runs.bug.screen);
  });

  it('ends on the one discount once the recalculation starts from the items', async () => {
    expect(capture.runs.fixed.app).toMatch(/\/shop-app-fixed\.mjs$/);
    expect(await screenOf('./shop-app-fixed.mjs')).toEqual(capture.runs.fixed.screen);
  });
});
