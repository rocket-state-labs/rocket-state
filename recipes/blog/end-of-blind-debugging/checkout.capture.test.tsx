// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { releaseOfSource } from '../../../docs/scripts/blog-release.mjs';

/**
 * What "The End of Blind Debugging" says of its capture holds, and these files are the ones the
 * capture mounted: one click shows one confirmation and writes two orders before the fix, and one
 * after it; the search finds three lines; the two pages differ by the button's handler alone.
 * Run as a production build would, so nothing reports anywhere.
 */
interface Event {
  msSinceSessionStart: number;
  action?: { type: string };
  changes?: Array<{ path: string; after?: unknown }>;
}

interface Run {
  screen: string[];
  calls: Array<{ tool: string; result: { events?: Event[] } }>;
}

const readHere = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const capture = JSON.parse(
  readHere(
    '../../../docs/.vitepress/theme/blog/articles/end-of-blind-debugging/captured/capture.json',
  ),
) as { capturedWith: { release: string }; runs: Record<'before' | 'fixed', Run> };
const writesOf = (run: Run) =>
  run.calls.find((call) => call.tool === 'wait_for_event')?.result.events ?? [];

describe('the capture the article reads', () => {
  it('was made with the release whose source this is', () => {
    expect(capture.capturedWith.release).toBe(releaseOfSource());
  });

  it('shows one confirmation for one click, before and after the fix', () => {
    for (const run of [capture.runs.before, capture.runs.fixed]) {
      expect(run.screen).toEqual([
        'screen: Review your order.',
        'screen: Thanks! Your order is confirmed.',
        'screen: 1 confirmation element(s) on the page',
      ]);
    }
  });

  it('has two order/placed writes for one click before the fix, and one after it', () => {
    const before = writesOf(capture.runs.before);
    expect(before.map((write) => write.action?.type)).toEqual(['order/placed', 'order/placed']);
    expect(before.map((write) => write.changes)).toEqual([
      [{ path: 'Orders.orders[0]', after: { id: 1, total: 65 } }],
      [{ path: 'Orders.orders[1]', after: { id: 2, total: 65 } }],
    ]);
    expect(writesOf(capture.runs.fixed)).toHaveLength(1);
  });
});

describe('the checkout of the article', () => {
  const environment = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';

  afterEach(() => {
    vi.resetModules();
    document.body.innerHTML = '';
  });

  /** The test of `checkout.spec.tsx`, against one page: how many orders one click placed. */
  async function ordersAfterOneClick(folder: string): Promise<number> {
    const { Checkout } = await import(`./${folder}/Checkout.tsx`);
    const { useOrders } = await import(`./${folder}/orders.ts`);
    const host = document.createElement('div');
    document.body.append(host);
    const root = createRoot(host);
    await act(async () => root.render(<Checkout />));
    await act(async () => (host.querySelector('[data-shop="place"]') as HTMLButtonElement).click());
    const count = useOrders.getState().orders.length;
    await act(async () => root.unmount());
    return count;
  }

  it('places two orders for one click before the fix, so the test fails with 2 !== 1', async () => {
    expect(await ordersAfterOneClick('app-before')).toBe(2);
  });

  it('places one order after it, so the test passes', async () => {
    expect(await ordersAfterOneClick('app-fixed')).toBe(1);
    process.env.NODE_ENV = environment;
  });

  it('differs from the fixed page by the button handler alone', () => {
    const before = readHere('./app-before/Checkout.tsx').split('\n');
    const after = readHere('./app-fixed/Checkout.tsx').split('\n');
    expect(before.filter((line) => !after.includes(line)).map((line) => line.trim())).toEqual([
      '<button type="submit" data-shop="place" onClick={placeOrder}>',
    ]);
    expect(readHere('./app-fixed/orders.ts')).toBe(readHere('./app-before/orders.ts'));
    expect(readHere('./app-fixed/checkout.spec.tsx')).toBe(
      readHere('./app-before/checkout.spec.tsx'),
    );
  });

  it('has three lines that name placeOrder: its definition and its two callers', () => {
    const lines = readHere('./app-before/Checkout.tsx').split('\n');
    expect(lines.filter((line) => line.includes('placeOrder'))).toHaveLength(3);
  });
});
