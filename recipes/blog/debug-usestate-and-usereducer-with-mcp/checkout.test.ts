import { readFileSync } from 'node:fs';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { releaseOfSource } from '../../../docs/scripts/blog-release.mjs';

/**
 * What "How to Debug React useState and useReducer With MCP" says of its capture holds, and these
 * files are the ones the capture ran: the checkout prints the screen the capture recorded, adding
 * the antenna ends the coupon draft and starts it again, Apply returns nothing, the fix keeps the
 * draft, StrictMode ends nothing, an unlabelled draft is invisible, and the test fails on the bug
 * and passes on the fix. Run as a production build would, so nothing reports anywhere.
 */
interface HookEvent {
  type: string;
  ended?: boolean;
  origin?: string;
  action?: { type: string };
  changes?: Array<{ path: string; before?: unknown; after?: unknown }>;
}

interface Call {
  tool: string;
  result: {
    events?: HookEvent[];
    timedOut?: boolean;
    labels?: Array<{ label: string }>;
    state?: Record<string, unknown>;
  };
}

interface Run {
  app: string;
  screen: string[];
  calls: Call[];
}

const readHere = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const capture = JSON.parse(
  readHere(
    '../../../docs/.vitepress/theme/blog/articles/debug-usestate-and-usereducer-with-mcp/captured/capture.json',
  ),
) as {
  capturedWith: { release: string };
  runs: Record<'bug' | 'fixed' | 'strict' | 'unlabelled' | 'tests', Run>;
};

const waitsOf = (run: Run) =>
  run.calls.filter((call) => call.tool === 'wait_for_event').map((call) => call.result);
const statusOf = (run: Run) => run.calls.find((call) => call.tool === 'status')?.result;
const stateOf = (run: Run) => run.calls.find((call) => call.tool === 'get_state')?.result.state;
const typesOf = (events: HookEvent[] = []) =>
  events.map((event) => (event.ended === true ? `${event.type} ended` : event.type));

describe('the capture the article reads', () => {
  it('was made with the release whose source this is', () => {
    expect(capture.capturedWith.release).toBe(releaseOfSource());
  });

  it('lists one label per labelled hook, and one fewer with the draft unlabelled', () => {
    expect(statusOf(capture.runs.bug)?.labels?.map((label) => label.label)).toEqual([
      'Coupon draft',
      'Cart',
      'Coupon',
      'Total',
    ]);
    expect(statusOf(capture.runs.unlabelled)?.labels).toHaveLength(3);
  });

  it('shows adding the antenna ending the draft and starting it again, with no action and no origin', () => {
    const [first, , antenna] = waitsOf(capture.runs.bug);
    const expected = [
      'useState/Coupon draft ended',
      'useState/Coupon draft',
      'useReducer/Cart',
      'useMemo/Total',
    ];
    expect(typesOf(antenna.events)).toEqual(expected);
    expect(typesOf(first.events)).toEqual(expected);
    const [, restart, cart, total] = antenna.events ?? [];
    expect(restart.origin).toBeUndefined();
    expect(restart.action).toBeUndefined();
    expect(restart.changes).toEqual([{ path: 'Coupon draft', after: '' }]);
    expect(cart.origin).toBe('AddButton');
    expect(cart.action).toEqual({ type: 'added', item: 'antenna' });
    expect(cart.changes).toEqual([{ path: 'Cart[1]', after: 'antenna' }]);
    expect(total.changes).toEqual([{ path: 'Total', before: 40, after: 60 }]);
  });

  it('shows typing as a change of the draft from CouponForm, and Apply returning nothing', () => {
    const [, typed, , applied] = waitsOf(capture.runs.bug);
    expect(typed.events?.[0].origin).toBe('CouponForm');
    expect(applied).toEqual(expect.objectContaining({ events: [], timedOut: true }));
    expect(stateOf(capture.runs.bug)).toEqual(
      expect.objectContaining({ Coupon: '', 'Coupon draft': '' }),
    );
  });

  it('shows the fix keeping the draft, in StrictMode too', () => {
    for (const run of [capture.runs.fixed, capture.runs.strict]) {
      const waits = waitsOf(run);
      expect(waits.flatMap((wait) => wait.events ?? []).some((event) => event.ended === true)).toBe(
        false,
      );
      expect(typesOf(waits[2].events)).toEqual(['useReducer/Cart', 'useMemo/Total']);
      const [coupon, total] = waits[3].events ?? [];
      expect(coupon).toEqual(
        expect.objectContaining({ type: 'useState/Coupon', origin: 'ApplyButton' }),
      );
      expect(total.changes).toEqual([{ path: 'Total', before: 60, after: 54 }]);
    }
  });

  it('shows typing into an unlabelled draft returning no event', () => {
    expect(waitsOf(capture.runs.unlabelled)[1]).toEqual(
      expect.objectContaining({ events: [], timedOut: true }),
    );
  });

  it('shows the test failing on the nested component and passing on the fixed one', () => {
    const printed = capture.runs.tests.screen.join('\n');
    const [buggy, fixed] = printed.split(/^\$ /m).slice(1);
    expect(buggy).toContain("'' !== 'ORBIT10'");
    expect(buggy).toMatch(/^ℹ fail 2$/m);
    expect(fixed).toMatch(/^ℹ pass 2$/m);
  });
});

describe('the checkout of the article', () => {
  let openShop: (typeof import('./shop.mjs'))['openShop'];

  // The page first (React DOM looks for a DOM as it loads), then React's development builds,
  // which have `act`; then shop.mjs as a production build loads it, so it turns no session on
  beforeAll(async () => {
    const environment = process.env.NODE_ENV;
    await import('./page.mjs');
    await import('react');
    await import('react-dom/client');
    process.env.NODE_ENV = 'production';
    ({ openShop } = await import('./shop.mjs'));
    process.env.NODE_ENV = environment;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function screenOf(file: string): Promise<string[]> {
    const printed: string[] = [];
    vi.spyOn(console, 'log').mockImplementation((line: string) => printed.push(line));
    const { Checkout } = await import(file);
    const shop = await openShop(Checkout);
    await shop.add('fuel-cell');
    await shop.type('ORBIT10');
    await shop.add('antenna');
    await shop.apply();
    await shop.close();
    return printed;
  }

  it('empties the coupon box when an item is added, as the capture says', async () => {
    expect(capture.runs.bug.app).toMatch(/\/checkout-app\.mjs$/);
    expect(await screenOf('./Checkout.jsx')).toEqual(capture.runs.bug.screen);
  });

  it('keeps the coupon box once CouponForm is declared at the top', async () => {
    expect(capture.runs.fixed.app).toMatch(/\/checkout-app-fixed\.mjs$/);
    expect(await screenOf('./CheckoutFixed.jsx')).toEqual(capture.runs.fixed.screen);
  });
});
