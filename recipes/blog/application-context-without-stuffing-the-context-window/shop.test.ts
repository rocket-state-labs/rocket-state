import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DEFAULT_MOST_CHARACTERS, LARGEST_MOST_CHARACTERS } from '../../../src/mcp/budget.ts';
import { releaseOfSource } from '../../../docs/scripts/blog-release.mjs';

/**
 * What "How to Give AI Coding Agents Application Context Without Stuffing Their Context Windows"
 * says of its capture holds, and the shop is the one the capture ran. The size of a reply is the
 * text the server sends: its result written as JSON with one space of indent. The figures the
 * article's frontmatter has to write out (its description, a takeaway, an answer) are held here
 * against the capture and the server's source, since a frontmatter line cannot read them.
 */
interface Change {
  path: string;
  before?: unknown;
  after?: unknown;
}

interface Event {
  type: string;
  action?: { type: string };
  changes?: Change[];
}

interface Call {
  tool: string;
  args: Record<string, unknown>;
  result: unknown;
}

interface Run {
  screen: string[];
  calls: Call[];
}

const readHere = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const capture = JSON.parse(
  readHere(
    '../../../docs/.vitepress/theme/blog/articles/application-context-without-stuffing-the-context-window/captured/capture.json',
  ),
) as {
  capturedWith: { release: string };
  runs: Record<'measure' | 'noisy' | 'except' | 'limits', Run>;
};
const article = readHere(
  '../../../docs/blog/application-context-without-stuffing-the-context-window.md',
);
const frontmatter = article.slice(0, article.indexOf('\n---', 4));

const { measure, noisy, except, limits } = capture.runs;
const sizeOf = (call: Call) =>
  typeof call.result === 'string'
    ? call.result.length
    : JSON.stringify(call.result, null, 1).length;
const find = (
  run: Run,
  tool: string,
  matches: (args: Record<string, unknown>) => boolean = () => true,
) => {
  const call = run.calls.find((candidate) => candidate.tool === tool && matches(candidate.args));
  if (call === undefined) throw new Error(`no ${tool} call`);
  return call;
};
const inWords = (value: number) => value.toLocaleString('en-US');

const waitAll = find(
  measure,
  'wait_for_event',
  (args) => !('label' in args || 'path' in args || 'except' in args),
);
const waitFiltered = measure.calls.filter(
  (call) => call.tool === 'wait_for_event' && call.args.detail === 'changes' && call !== waitAll,
);
const stateShop = find(
  measure,
  'get_state',
  (args) => args.path === 'Shop' && !('depth' in args || 'maxChars' in args),
);
const stateCart = find(measure, 'get_state', (args) => args.path === 'Shop.cart');

describe('the capture the article reads', () => {
  it('was made with the release whose source this is', () => {
    expect(capture.capturedWith.release).toBe(releaseOfSource());
  });

  it('gives the same filtered event three ways, much smaller than the unfiltered page', () => {
    const sizes = waitFiltered.map(sizeOf);
    expect(new Set(sizes).size).toBe(1);
    expect(sizes[0]).toBeLessThan(sizeOf(waitAll) / 10);
    expect(sizeOf(stateCart)).toBeLessThan(sizeOf(stateShop) / 10);
  });

  it("writes the server's limits in the frontmatter as its source and its replies have them", () => {
    const range =
      /from (\d+) to (\d+)/.exec(
        String(find(limits, 'get_state', (args) => args.maxChars === 1).result),
      ) ?? [];
    expect(Number(range[2])).toBe(LARGEST_MOST_CHARACTERS);
    expect(frontmatter).toContain(
      `from ${inWords(Number(range[1]))} to ${inWords(LARGEST_MOST_CHARACTERS)} characters`,
    );
    expect(frontmatter).toContain(
      `the server's default of ${inWords(DEFAULT_MOST_CHARACTERS)} characters`,
    );
  });

  it('shows a first page mostly of clock ticks, with the click among them', () => {
    const page = waitAll.result as { events: Event[]; hasMore: boolean };
    expect(page.hasMore).toBe(true);
    const ticks = page.events.filter((event) => event.type === 'zustand/Clock');
    expect(ticks.length).toBe(page.events.length - 1);
    const click = page.events.find((event) => event.type === 'zustand/Shop');
    expect(click?.action?.type).toBe('cart/added');
    expect(click?.changes).toEqual([
      { path: 'Shop.cart.items[0]', after: { sku: 'sku-0007', qty: 1 } },
      { path: 'Shop.cart.total', before: 0, after: 55 },
    ]);
  });

  it('finds the value in three places, and in one under the cart', () => {
    const everywhere = find(measure, 'find_in_state', (args) => !('path' in args)).result as {
      matches: Array<{ path: string }>;
    };
    expect(everywhere.matches.map((match) => match.path.split(/[.[]/)[1])).toEqual([
      'products',
      'orders',
      'cart',
    ]);
    const inCart = find(measure, 'find_in_state', (args) => args.path === 'Shop.cart').result as {
      matches: unknown[];
    };
    expect(inCart.matches).toHaveLength(1);
  });

  it('maps the label one level deep, and says how it shortened a smaller reply', () => {
    const map = find(measure, 'get_state', (args) => args.depth === 1).result as {
      state: Record<string, unknown>;
    };
    expect(map.state.products).toBe('[list of 400]');
    const small = find(measure, 'get_state', (args) => args.maxChars === 2000).result as {
      depthUsed: number;
      shallower: string;
    };
    expect(small.depthUsed).toBe(2);
    expect(small.shallower).toContain('maxChars');
  });

  it('keeps the token in the app', () => {
    const shop = stateShop.result as { state: { user: { accessToken: unknown } } };
    expect(shop.state.user.accessToken).toEqual({ __type: 'Redacted' });
  });

  it('loses the click from a full buffer, and keeps it when the noisy store is left out', () => {
    const lastStatus = (run: Run) =>
      run.calls.filter((call) => call.tool === 'status').at(-1)?.result as Record<string, unknown>;
    const listed = (run: Run) =>
      find(run, 'list_events').result as { events: Event[]; notHeld?: string };
    expect(lastStatus(noisy).eventsHeld).toBe(lastStatus(noisy).eventLimit);
    expect(Number(lastStatus(noisy).eventsDroppedOverLimit)).toBeGreaterThan(0);
    expect(listed(noisy).events).toEqual([]);
    expect(listed(noisy).notHeld).toMatch(/no longer held/);
    expect(lastStatus(except).notReporting).toEqual(['Clock']);
    expect(listed(except).events.map((event) => event.action?.type)).toEqual(['cart/added']);
  });
});

describe('the shop of the article', () => {
  it('adds the price of sku-0007 to the total', async () => {
    const environment = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    const { startShop } = await import('./shop.ts');
    const app = startShop();
    app.shop.getState().add('sku-0007');
    expect(app.shop.getState().cart).toEqual({ items: [{ sku: 'sku-0007', qty: 1 }], total: 55 });
    app.stop();
    process.env.NODE_ENV = environment;
  });
});
