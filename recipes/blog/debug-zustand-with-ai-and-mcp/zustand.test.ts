import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { releaseOfSource } from '../../../docs/scripts/blog-release.mjs';

/**
 * What "How to Debug Zustand State With AI and MCP" says of its capture holds, and these files
 * are the ones the capture ran: with two stores under one label the status line, the console
 * warning and the screen give the bug away while the events are right; with one store they do
 * not, and the events are the same apart from ids, times and cursors; the test fails on the
 * drawer and then passes; a write with no name has no action; a write in place leaves no event;
 * and stores handed to reportZustandStore() report no action.
 */
interface Event {
  id: number;
  msSinceSessionStart: number;
  type: string;
  action?: { type: string };
  changes?: Array<{ path: string; before?: unknown; after?: unknown }>;
}

interface Call {
  tool: string;
  result: {
    events?: Event[];
    timedOut?: boolean;
    state?: unknown;
    unchangedReportsNotStored?: number;
    labels?: Array<{ label: string; unchangedRepeats?: string }>;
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
    '../../../docs/.vitepress/theme/blog/articles/debug-zustand-with-ai-and-mcp/captured/capture.json',
  ),
) as { capturedWith: { release: string }; runs: Record<string, Run> };

const { twoStores, oneStore, testTwoStores, testOneStore, noEvent } = capture.runs;
const callsOf = (run: Run, tool: string) => run.calls.filter((call) => call.tool === tool);
const waitsOf = (run: Run) =>
  callsOf(run, 'wait_for_event').map((call) => call.result.events ?? []);
/** An event without what changes on every run. */
const shape = ({ id, msSinceSessionStart, ...event }: Event) => event;

describe('the capture the article reads', () => {
  it('was made with the release whose source this is', () => {
    expect(capture.capturedWith.release).toBe(releaseOfSource());
  });

  it('shows the count at 1 and the drawer at 0 with two stores, and both at 1 with one', () => {
    expect(twoStores.screen).toContain('screen: badge 1, drawer Cart (0)');
    expect(
      oneStore.screen.some((line) => line.startsWith('screen: badge 1, drawer Cart (1)')),
    ).toBe(true);
  });

  it('reads the click as the drawer opening, then cart/add putting the item in', () => {
    const [click] = waitsOf(twoStores);
    expect(click.map((event) => [event.type, event.action?.type])).toEqual([
      ['zustand/Ui', 'ui/toggledCart'],
      ['zustand/Cart', 'cart/add'],
    ]);
    expect(click[1].changes).toEqual([{ path: 'Cart.items[0]', after: 'fuel-cell' }]);
    expect(callsOf(twoStores, 'get_state')[0].result.state).toMatchObject({ items: ['fuel-cell'] });
  });

  it('gives the second store away in status and in the console, and only with two stores', () => {
    const [first] = callsOf(twoStores, 'status');
    expect(first.result.labels?.find((label) => label.label === 'Cart')?.unchangedRepeats).toMatch(
      /^Reported 1 more times/,
    );
    expect(first.result.unchangedReportsNotStored).toBe(1);
    expect(twoStores.screen[0]).toMatch(/two stores are reported as "Cart"/);
    const [fixed] = callsOf(oneStore, 'status');
    expect(fixed.result.labels?.some((label) => label.unchangedRepeats !== undefined)).toBe(false);
    expect(fixed.result.unchangedReportsNotStored).toBe(0);
    expect(oneStore.screen.some((line) => line.includes('two stores'))).toBe(false);
  });

  it('reads the same events with one store, apart from ids, times and cursors', () => {
    expect(waitsOf(oneStore).map((events) => events.map(shape))).toEqual(
      waitsOf(twoStores).map((events) => events.map(shape)),
    );
  });

  it('fails the test on the drawer with two stores, and passes it with one', () => {
    expect(testTwoStores.screen.some((line) => line.includes("'Cart (0)'"))).toBe(true);
    expect(testTwoStores.screen).toContain('ℹ fail 1');
    expect(testOneStore.screen).toContain('ℹ pass 1');
  });

  it('reports a write with no name with no action', () => {
    const [, clear] = waitsOf(twoStores);
    expect(clear).toHaveLength(1);
    expect(clear[0].action).toBeUndefined();
    expect(clear[0].changes).toEqual([{ path: 'Cart.items[0]', before: 'fuel-cell' }]);
  });

  it('reports no event for a write in place, and the item with the next write, under its name', () => {
    const [inPlace, next, handed] = callsOf(noEvent, 'wait_for_event').map((call) => call.result);
    expect(inPlace.events).toEqual([]);
    expect(inPlace.timedOut).toBe(true);
    expect(callsOf(noEvent, 'get_state')[0].result.state).toEqual([]);
    expect(next.events?.map((event) => event.action?.type)).toEqual(['cart/add']);
    expect(next.events?.[0].changes?.map((change) => change.after)).toEqual([
      'heat-shield',
      'antenna',
    ]);
    expect(handed.events?.map((event) => [event.type, event.action])).toEqual([
      ['zustand/HookUi', undefined],
      ['zustand/VanillaShop', undefined],
    ]);
  });
});

describe('the page of the article', () => {
  it('shows the drawer at 0 with two stores, and at 1 with one', async () => {
    const { mountApp } = await import('./mount.tsx');
    const shown: string[] = [];
    for (const parts of [
      await import('./provider-two-stores.tsx'),
      await import('./provider-one-store.tsx'),
    ]) {
      const { uiStore, useCart } = await import('./stores.ts');
      useCart.setState({ items: [] });
      uiStore.setState({ cartOpen: false });
      const page = await mountApp(parts);
      await page.click('open-cart');
      await page.click('add-fuel-cell');
      shown.push(
        `${page.text('cart-badge')} ${page.text('cart-drawer')?.match(/Cart \(\d+\)/)?.[0]}`,
      );
      await page.close();
    }
    expect(shown).toEqual(['1 Cart (0)', '1 Cart (1)']);
  });
});
