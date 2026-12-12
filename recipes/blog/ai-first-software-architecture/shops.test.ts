import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { releaseOfSource } from '../../../docs/scripts/blog-release.mjs';

/**
 * What "Why AI-First Software Architecture Will Look Different" says of its capture holds, and the
 * apps are the ones the capture ran: the shared store's three events name no feature and its page
 * ends on "Product not found"; named, the third names `cart/lineInspected` and the page is still
 * wrong; split in two, each write has its own domain and the page stays on the product; as pods,
 * the inspector's write wakes nothing. Run as a production build would, so nothing reports.
 */
interface Event {
  type: string;
  action?: { type: string };
  origin?: string;
  triggeredBy?: string[];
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
    '../../../docs/.vitepress/theme/blog/articles/ai-first-software-architecture/captured/capture.json',
  ),
) as { capturedWith: { release: string }; runs: Record<string, Run> };
const eventsOf = (name: string) =>
  capture.runs[name].calls.find((call) => call.tool === 'wait_for_event')?.result.events ?? [];

describe('the capture the article reads', () => {
  it('was made with the release whose source this is', () => {
    expect(capture.capturedWith.release).toBe(releaseOfSource());
  });

  it('shows the shared store writing a number into the product id, with no action', () => {
    const events = eventsOf('before-anon');
    expect(events.map((event) => event.action)).toEqual([undefined, undefined, undefined]);
    expect(events[2].changes).toEqual([{ path: 'Shop.selected', before: 'fuel-cell', after: 0 }]);
    expect(capture.runs['before-anon'].screen.at(-1)).toBe('product page: Product not found');
  });

  it('names the inspector once each write has a name, and the page is still wrong', () => {
    expect(eventsOf('before-named')[2].action).toEqual({ type: 'cart/lineInspected' });
    expect(capture.runs['before-named'].screen.at(-1)).toBe('product page: Product not found');
  });

  it('keeps the page on the product once each field has one meaning', () => {
    expect(eventsOf('after').map((event) => event.type)).toEqual([
      'zustand/Catalog',
      'zustand/Cart',
      'zustand/Cart',
    ]);
    expect(new Set(capture.runs.after.screen)).toEqual(new Set(['product page: Fuel cell']));
  });

  it("names each pod write's origin, and the inspector's write wakes nothing", () => {
    const events = eventsOf('pods');
    expect(events[0].origin).toBe('ProductList');
    expect(events[1].triggeredBy).toEqual(['Catalog.selectedProductId']);
    expect(events.at(-1)?.origin).toBe('LineRow');
    expect(events.filter((event) => event.triggeredBy !== undefined)).toHaveLength(2);
  });
});

describe('the apps of the article', () => {
  const environment = process.env.NODE_ENV;

  afterEach(() => {
    vi.restoreAllMocks();
    process.env.NODE_ENV = environment;
  });

  for (const [run, file] of [
    ['before-anon', './shop-before.mjs'],
    ['before-named', './shop-named.mjs'],
    ['after', './shop-after.mjs'],
    ['pods', './shop-pods.mjs'],
  ]) {
    it(`prints what the capture printed: ${run}`, async () => {
      process.env.NODE_ENV = 'production';
      const printed: string[] = [];
      vi.spyOn(console, 'log').mockImplementation((line: string) => printed.push(line));
      const app = await import(file);
      for (const click of app.clicks) click();
      expect(capture.runs[run].app.endsWith(file.slice(1))).toBe(true);
      expect(printed).toEqual(capture.runs[run].screen);
    });
  }
});
