import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { releaseOfSource } from '../../../docs/scripts/blog-release.mjs';

/**
 * What "Your AI Coding Agent Is Programming Blind" says of its capture holds, and these files are
 * the ones the capture ran: the cart prints what the capture says its screen showed, the saved
 * cart's answer removes the item in the replace and keeps it in the merge, and the two apps
 * differ by the fix alone. Run as a production build would, so nothing reports anywhere.
 */
interface Event {
  action?: { type: string };
  changes?: Array<{ path: string; before?: unknown; after?: unknown }>;
}

interface Run {
  app: string;
  screen: string[];
  calls: Array<{ tool: string; result: { events?: Event[] } }>;
}

const readHere = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const capture = JSON.parse(
  readHere(
    '../../../docs/.vitepress/theme/blog/articles/your-ai-coding-agent-is-programming-blind/captured/capture.json',
  ),
) as { capturedWith: { release: string }; runs: Record<'replace' | 'merge', Run> };

const eventsOf = (run: Run) =>
  run.calls.find((call) => call.tool === 'list_events')?.result.events ?? [];

async function screenOf(app: string): Promise<string[]> {
  const printed: string[] = [];
  vi.spyOn(console, 'log').mockImplementation((line: string) => printed.push(line));
  vi.useFakeTimers();
  await import(app);
  await vi.advanceTimersByTimeAsync(2000);
  return printed;
}

describe('the capture the article reads', () => {
  it('was made with the release whose source this is', () => {
    expect(capture.capturedWith.release).toBe(releaseOfSource());
  });

  it('has the three writes, in order, in both runs', () => {
    const actions = ['cart/add', 'cart/stockChecked', 'cart/loaded'];
    expect(eventsOf(capture.runs.replace).map((event) => event.action?.type)).toEqual(actions);
    expect(eventsOf(capture.runs.merge).map((event) => event.action?.type)).toEqual(actions);
  });

  it('shows the saved cart removing the item, and the merge keeping it', () => {
    const [added, checked, loaded] = eventsOf(capture.runs.replace);
    expect(added.changes).toEqual([{ path: 'Cart.items[0]', after: 'fuel-cell' }]);
    expect(checked.changes).toBeUndefined();
    expect(loaded.changes?.[0]).toEqual({ path: 'Cart.items[0]', before: 'fuel-cell' });
    expect(eventsOf(capture.runs.merge)[2].changes).toEqual([
      { path: 'Cart.loaded', before: false, after: true },
    ]);
  });
});

describe('the cart of the article', () => {
  const environment = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('ends on an empty cart when the saved cart replaces it', async () => {
    expect(capture.runs.replace.app).toMatch(/\/cart-app\.mjs$/);
    expect(await screenOf('./cart-app.mjs')).toEqual(capture.runs.replace.screen);
  });

  it('keeps the item when the saved cart is merged', async () => {
    expect(capture.runs.merge.app).toMatch(/\/cart-app-fixed\.mjs$/);
    expect(await screenOf('./cart-app-fixed.mjs')).toEqual(capture.runs.merge.screen);
    process.env.NODE_ENV = environment;
  });

  it('differs from the fixed app by the fix alone', () => {
    const isMarker = (line: string) => /#(end)?region/.test(line);
    const bug = readHere('./cart-app.mjs').split('\n');
    const fixed = readHere('./cart-app-fixed.mjs').split('\n');
    const onlyFixed = fixed.filter((line) => !bug.includes(line) && !isMarker(line));
    expect(onlyFixed.map((line) => line.trim())).toEqual([
      '// cart-app-fixed.mjs: a small cart, a "screen" that shows its badge, and a user who clicks once.',
      "set((cart) => ({ items: [...saved, ...cart.items], loaded: true }), false, 'cart/loaded');",
    ]);
  });
});
