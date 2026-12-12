import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { releaseOfSource } from '../../../docs/scripts/blog-release.mjs';

/**
 * What "The Problem With AI Coding Isn't Just Intelligence. It's Visibility." says of its capture
 * holds, and these files are the ones the capture ran: both answers leave the same screen, the
 * `fulfilled` events differ in their payload alone, the one-name fix adds the two products in
 * stock, and the promotion's write is exact while the written rule gives another number. Run as a
 * production build would, so nothing reports anywhere.
 */
interface Event {
  id: number;
  msSinceSessionStart: number;
  type: string;
  action?: { type: string; payload?: unknown };
  changes?: Array<{ path: string; before?: unknown; after?: unknown }>;
}

interface Run {
  app: string;
  screen: string[];
  calls: Array<{ tool: string; result: { events?: Event[] } }>;
}

type RunName = 'empty' | 'renamed' | 'fixed' | 'promo';

const readHere = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const capture = JSON.parse(
  readHere(
    '../../../docs/.vitepress/theme/blog/articles/ai-coding-visibility-problem/captured/capture.json',
  ),
) as { capturedWith: { release: string }; runs: Record<RunName, Run> };

const eventsOf = (name: RunName) =>
  capture.runs[name].calls.find((call) => call.tool === 'list_events')?.result.events ?? [];
const fulfilledOf = (name: RunName) =>
  eventsOf(name).find((event) => event.action?.type === 'products/load/fulfilled') as Event;

describe('the capture the article reads', () => {
  it('was made with the release whose source this is', () => {
    expect(capture.capturedWith.release).toBe(releaseOfSource());
  });

  it('shows the same screen for an empty answer and for a renamed field', () => {
    expect(capture.runs.renamed.screen).toEqual(capture.runs.empty.screen);
    expect(capture.runs.renamed.screen.at(-1)).toBe('screen: No products found');
  });

  it('has fulfilled events with the same changes and different payloads', () => {
    const empty = fulfilledOf('empty');
    const renamed = fulfilledOf('renamed');
    expect(renamed.changes).toEqual(empty.changes);
    expect(renamed.changes).toEqual([
      { path: 'Shop.products.loading', before: true, after: false },
    ]);
    expect(empty.action?.payload).toEqual([]);
    expect(
      (renamed.action?.payload as Array<Record<string, unknown>>).every(
        (product) => 'in_stock' in product,
      ),
    ).toBe(true);
  });

  it('adds the two products in stock once the name is fixed', () => {
    expect(fulfilledOf('fixed').changes?.map((change) => change.path)).toEqual([
      'Shop.products.list[0]',
      'Shop.products.list[1]',
      'Shop.products.loading',
    ]);
    expect(capture.runs.fixed.screen.at(-1)).toBe('screen: Fuel cell, Antenna');
  });

  it('reports the promotion exactly, 40 to 31, where the written rule gives 31.5', () => {
    const [promo] = eventsOf('promo');
    expect(promo.action?.type).toBe('cart/promoApplied');
    expect(promo.changes).toEqual([{ path: 'Shop.cart.total', before: 40, after: 31 }]);
    expect((40 - 5) * 0.9).toBe(31.5);
    expect(readHere('./promo-app.mjs')).toContain('take 5 off first, then 10%');
  });
});

describe('the product list of the article', () => {
  const environment = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.resetModules();
    delete process.env.SERVER_ANSWER;
  });

  async function screenOf(app: string, answer: string): Promise<string[]> {
    process.env.SERVER_ANSWER = answer;
    const printed: string[] = [];
    vi.spyOn(console, 'log').mockImplementation((line: string) => printed.push(line));
    vi.useFakeTimers();
    await import(app);
    await vi.advanceTimersByTimeAsync(1000);
    return printed;
  }

  it('prints what the capture says each run showed', async () => {
    expect(await screenOf('./shop-app.ts', 'empty')).toEqual(capture.runs.empty.screen);
    vi.resetModules();
    expect(await screenOf('./shop-app.ts', 'renamed')).toEqual(capture.runs.renamed.screen);
    vi.resetModules();
    expect(await screenOf('./shop-app-fixed.ts', 'renamed')).toEqual(capture.runs.fixed.screen);
    process.env.NODE_ENV = environment;
  });

  it('differs from the fixed app by the one name alone', () => {
    const bug = readHere('./shop-app.ts').split('\n');
    const fixed = readHere('./shop-app-fixed.ts').split('\n');
    const onlyFixed = fixed.filter((line) => !bug.includes(line));
    expect(onlyFixed.map((line) => line.trim())).toEqual([
      '// shop-app-fixed.ts: a product list that loads from a server, and a "screen" that prints what it shows.',
      'state.list = action.payload.filter((product) => product.in_stock);',
    ]);
  });
});
