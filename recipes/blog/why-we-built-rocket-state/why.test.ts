import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { releaseOfSource } from '../../../docs/scripts/blog-release.mjs';

/**
 * What "State Management in the AI Era: Why We Built Rocket State" says of its capture holds, and
 * these files are the ones the capture ran: the page prints what the capture says its screen
 * showed, the events name the click, the total and the rule, the fix adds the write the bug left
 * out, the counts are the ones its table reads, and an adapter reports less than a pod. The
 * session is left off here (its switch is replaced), so nothing reports anywhere.
 */
vi.mock('rocket-state/devtools', () => ({ rocketStateReduxDevTools: { enable: () => undefined } }));

interface Event {
  type: string;
  origin?: string;
  action?: { type: string };
  triggeredBy?: string[];
  changes?: Array<{ path: string; before?: unknown; after?: unknown }>;
}

interface Run {
  app: string;
  screen: string[];
  calls: Array<{ tool: string; result: { events?: Event[]; values?: Record<string, unknown> } }>;
}

const readHere = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const capture = JSON.parse(
  readHere(
    '../../../docs/.vitepress/theme/blog/articles/why-we-built-rocket-state/captured/capture.json',
  ),
) as {
  capturedWith: { release: string };
  runs: Record<'buggy' | 'fixed' | 'counts' | 'zustand' | 'twoKinds', Run>;
};

const resultOf = (run: Run, tool: string) => run.calls.find((call) => call.tool === tool)?.result;
const eventsOf = (run: Run) => resultOf(run, 'wait_for_event')?.events ?? [];

describe('the capture the article reads', () => {
  it('was made with the release whose source this is', () => {
    expect(capture.capturedWith.release).toBe(releaseOfSource());
  });

  it('shows the click, the total and the rule, and no write of the fee, with the bug', () => {
    const [added, total, rule, ...rest] = eventsOf(capture.runs.buggy);
    expect(added).toMatchObject({ type: 'pod/Cart', origin: 'AddButton' });
    expect(added.changes).toEqual([{ path: 'Cart.items[1]', after: { id: 'antenna', price: 20 } }]);
    expect(total).toMatchObject({ type: 'computedPod/Total', triggeredBy: ['Cart.items'] });
    expect(total.changes).toEqual([{ path: 'Total', before: 30, after: 50 }]);
    expect(rule).toMatchObject({ type: 'satellite/Shipping fee', triggeredBy: ['Total'] });
    expect(rule.changes).toBeUndefined();
    expect(rest).toEqual([]);
    expect(resultOf(capture.runs.buggy, 'get_state')?.values).toEqual({
      Total: 50,
      Shipping: { fee: 5 },
    });
  });

  it('adds the write of the fee, named after the satellite, once the rule is fixed', () => {
    const events = eventsOf(capture.runs.fixed);
    expect(events.map((event) => event.type)).toEqual([
      'pod/Cart',
      'computedPod/Total',
      'satellite/Shipping fee',
      'pod/Shipping',
    ]);
    expect(events[3]).toMatchObject({ origin: 'satellite/Shipping fee' });
    expect(events[3].changes).toEqual([{ path: 'Shipping.fee', before: 5, after: 0 }]);
  });

  it('gives the Zustand cart an action and no origin or trigger', () => {
    const [added, ...rest] = eventsOf(capture.runs.zustand);
    expect(added).toMatchObject({ type: 'zustand/Cart', action: { type: 'cart/add' } });
    expect(added.origin).toBeUndefined();
    expect(added.triggeredBy).toBeUndefined();
    expect(rest).toEqual([]);
  });

  it('lists the store and the pod in one session, in the order the click wrote them', () => {
    const [store, fee] = eventsOf(capture.runs.twoKinds);
    expect(store).toMatchObject({ type: 'zustand/Cart', action: { type: 'cart/add' } });
    expect(fee).toMatchObject({ type: 'pod/Shipping', origin: 'AddButton' });
    expect(fee.changes).toEqual([{ path: 'Shipping.fee', before: 5, after: 0 }]);
  });
});

describe('the cart of the article', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function screenOf(app: string): Promise<string[]> {
    const printed: string[] = [];
    vi.spyOn(console, 'log').mockImplementation((line: string) => printed.push(line));
    vi.resetModules();
    const { shop } = (await import(app)) as typeof import('./shop-buggy.tsx');
    await shop.click('#add-fuel');
    await shop.click('#add-antenna');
    return printed;
  }

  it('keeps the $5.00 fee at a total of $50 with the bug', async () => {
    expect(capture.runs.buggy.app).toMatch(/\/shop-buggy\.tsx$/);
    expect(await screenOf('./shop-buggy.tsx')).toEqual(capture.runs.buggy.screen);
  });

  it('ships for free at $50 once the rule is fixed', async () => {
    expect(capture.runs.fixed.app).toMatch(/\/shop-fixed\.tsx$/);
    expect(await screenOf('./shop-fixed.tsx')).toEqual(capture.runs.fixed.screen);
  });

  it('renders only the components that read what each write changed', async () => {
    const printed: string[] = [];
    vi.spyOn(console, 'log').mockImplementation((line: string) => printed.push(line));
    vi.resetModules();
    await import('./narrow-subscription.tsx');
    expect(printed).toEqual(capture.runs.counts.screen);
  });

  it('differs from the fixed cart by one character', () => {
    const isComment = (line: string) => line.trim().startsWith('//');
    const buggy = readHere('./cart-buggy.ts')
      .split('\n')
      .filter((line) => !isComment(line));
    const fixed = readHere('./cart.ts')
      .split('\n')
      .filter((line) => !isComment(line));
    expect(buggy.filter((line) => !fixed.includes(line)).map((line) => line.trim())).toEqual([
      'shipping$.fee.set(total > 50 ? 0 : 5); // the bug: free should start AT 50',
    ]);
    expect(fixed.filter((line) => !buggy.includes(line)).map((line) => line.trim())).toEqual([
      'shipping$.fee.set(total >= 50 ? 0 : 5);',
    ]);
  });
});
