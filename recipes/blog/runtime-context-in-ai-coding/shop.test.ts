import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { releaseOfSource } from '../../../docs/scripts/blog-release.mjs';

/**
 * What "What Is Runtime Context in AI Coding, and Why Does It Matter?" says of its capture holds,
 * and these files are the ones the capture ran: the code alone gives 40, the running shop gives 36
 * with the coupon an earlier visit saved, the same click with no saved coupon gives 40, the
 * unconnected memory is not found and the token stays in the app. The shop is run as a production
 * build would run it, so nothing reports anywhere.
 */
interface Change {
  path: string;
  before?: unknown;
  after?: unknown;
}

interface Event {
  msSinceSessionStart: number;
  action?: { type: string };
  changes?: Change[];
}

interface Call {
  tool: string;
  args: Record<string, unknown>;
  result: Record<string, unknown>;
}

interface Run {
  app: string;
  screen: string[];
  calls: Call[];
}

const readHere = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const capture = JSON.parse(
  readHere(
    '../../../docs/.vitepress/theme/blog/articles/runtime-context-in-ai-coding/captured/capture.json',
  ),
) as { capturedWith: { release: string }; runs: Record<'static' | 'coupon' | 'noCoupon', Run> };

const callsOf = (run: Run, tool: string) => run.calls.filter((call) => call.tool === tool);
const addedOf = (run: Run) =>
  (callsOf(run, 'wait_for_event')[0].result.events as Event[]).find(
    (event) => event.action?.type === 'cart/added',
  );
const totalChangeOf = (run: Run) =>
  addedOf(run)?.changes?.find((change) => change.path === 'Shop.cart.total');
const stateAt = (run: Run, path: string) =>
  callsOf(run, 'get_state').find((call) => call.args.path === path)?.result.state;
const matchesOf = (run: Run, text: string) =>
  callsOf(run, 'find_in_state').find((call) => call.args.text === text)?.result.matches as Array<{
    path: string;
  }>;

describe('the capture the article reads', () => {
  it('was made with the release whose source this is', () => {
    expect(capture.capturedWith.release).toBe(releaseOfSource());
  });

  it('reads a total of 40 from the code on its own starting values', () => {
    expect(capture.runs.static.screen.at(-1)).toBe('inferred total: 40');
  });

  it('shows the running shop at 36, with the saved coupon', () => {
    expect(capture.runs.coupon.screen).toEqual(['screen: total 36']);
    expect(totalChangeOf(capture.runs.coupon)).toEqual({
      path: 'Shop.cart.total',
      before: 0,
      after: 36,
    });
    expect(stateAt(capture.runs.coupon, 'Shop.cart')).toMatchObject({
      coupon: 'ORBIT10',
      percentOff: 10,
      total: 36,
    });
    expect(matchesOf(capture.runs.coupon, 'ORBIT10').map((match) => match.path)).toEqual([
      'Shop.cart.coupon',
    ]);
  });

  it('shows the coupon restored before the click, in the same store', () => {
    const events = callsOf(capture.runs.coupon, 'list_events')[0].result.events as Event[];
    const restored = events.find((event) => event.action?.type === 'cart/couponRestored');
    expect(restored?.changes).toEqual([
      { path: 'Shop.cart.coupon', before: null, after: 'ORBIT10' },
      { path: 'Shop.cart.percentOff', before: 0, after: 10 },
    ]);
    expect(restored?.msSinceSessionStart).toBeLessThan(
      addedOf(capture.runs.coupon)?.msSinceSessionStart ?? 0,
    );
  });

  it('gives 40 for the same click with no saved coupon', () => {
    expect(capture.runs.noCoupon.screen).toEqual(['screen: total 40']);
    expect(totalChangeOf(capture.runs.noCoupon)).toEqual({
      path: 'Shop.cart.total',
      before: 0,
      after: 40,
    });
    expect(matchesOf(capture.runs.noCoupon, 'ORBIT10')).toEqual([]);
  });

  it('finds nothing of the unconnected memory, lists one label and keeps the token in the app', () => {
    expect(matchesOf(capture.runs.coupon, 'newsletter')).toEqual([]);
    const labels = callsOf(capture.runs.coupon, 'status')[0].result.labels as Array<{
      label: string;
    }>;
    expect(labels.map((entry) => entry.label)).toEqual(['Shop']);
    expect(stateAt(capture.runs.coupon, 'Shop.session')).toEqual({
      user: 'ada',
      accessToken: { __type: 'Redacted' },
    });
  });
});

describe('the shop of the article', () => {
  const environment = process.env.NODE_ENV;

  afterEach(() => {
    vi.restoreAllMocks();
    vi.resetModules();
    delete process.env.SAVED_COUPON;
    process.env.NODE_ENV = environment;
  });

  async function screenOf(savedCoupon?: string): Promise<string[]> {
    // A fresh shop each time: the page opens again
    vi.resetModules();
    vi.restoreAllMocks();
    process.env.NODE_ENV = 'production';
    if (savedCoupon !== undefined) process.env.SAVED_COUPON = savedCoupon;
    const printed: string[] = [];
    vi.spyOn(console, 'log').mockImplementation((...parts: unknown[]) =>
      printed.push(parts.join(' ')),
    );
    const { clickAddFuelCell } = await import('./shop.mjs');
    clickAddFuelCell();
    return printed;
  }

  it('prints what the capture says the screen showed, with and without the saved coupon', async () => {
    expect(await screenOf()).toEqual(capture.runs.coupon.screen);
    expect(await screenOf('none')).toEqual(capture.runs.noCoupon.screen);
  });

  it('prints the reading of the code the capture quotes', async () => {
    const printed: string[] = [];
    vi.spyOn(console, 'log').mockImplementation((...parts: unknown[]) =>
      printed.push(parts.join(' ')),
    );
    await import('./static-reading.mjs');
    expect(printed).toEqual(capture.runs.static.screen);
  });
});
