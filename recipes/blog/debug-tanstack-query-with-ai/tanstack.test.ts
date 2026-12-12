import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { releaseOfSource } from '../../../docs/scripts/blog-release.mjs';

/**
 * What "AI-Powered Debugging for TanStack Query" says of its capture holds, and these files are
 * the ones the capture ran: the same screen for three faults, and a different trace for each; an
 * invalidation with the wrong key reported once, with `matched: 0`, and nothing for the stock
 * query; a later focus that repairs it with a fetch of no origin; a lagging read whose success
 * changes no data; a refusal with no invalidation and no error event; and the fixed order, the
 * mutation's success last.
 */
interface Event {
  msSinceSessionStart: number;
  type: string;
  origin?: string;
  action?: { type: string; matched?: number };
  changes?: Array<{ path: string; before?: unknown; after?: unknown }>;
}

interface Run {
  app: string;
  screen: string[];
  calls: Array<{
    tool: string;
    result: { events?: Event[]; errorEvents?: number; state?: Record<string, unknown> };
  }>;
}

const readHere = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const capture = JSON.parse(
  readHere(
    '../../../docs/.vitepress/theme/blog/articles/debug-tanstack-query-with-ai/captured/capture.json',
  ),
) as { capturedWith: { release: string }; runs: Record<string, Run> };

const STOCK = 'tanstackQuery/Queries ["stock"]';
const waitsOf = (run: Run) =>
  run.calls
    .filter((call) => call.tool === 'wait_for_event')
    .map((call) => call.result.events ?? []);
const steps = (events: Event[]) =>
  events.map(
    (event) => `${event.type.replace('tanstackQuery/Queries ', '')} ${event.action?.type}`,
  );
const { typo, defaultStale, lagging, soldOut, fixed } = capture.runs;

describe('the capture the article reads', () => {
  it('was made with the release whose source this is', () => {
    expect(capture.capturedWith.release).toBe(releaseOfSource());
  });

  it('shows 12 after the click for all three faults, and 11 once fixed', () => {
    for (const run of [typo, lagging, soldOut])
      expect(run.screen[1]).toMatch(/^screen after the click: Fuel cells in stock: 12/);
    expect(soldOut.screen[1]).toMatch(/Could not reserve: 409 fuel-cell is sold out$/);
    expect(fixed.screen[1]).toBe('screen after the click: Fuel cells in stock: 11');
  });

  it('reads the typo as one call that matched nothing, and nothing for the stock query', () => {
    const [click] = waitsOf(typo);
    expect(steps(click)).toEqual([
      'mutations added',
      'mutations pending',
      'calls invalidateQueries',
      'mutations success',
    ]);
    expect(click[2].action?.matched).toBe(0);
    expect(click.some((event) => event.type === STOCK)).toBe(false);
    const state = typo.calls.find((call) => call.tool === 'get_state')?.result.state;
    expect(state).toMatchObject({
      state: 'fresh',
      isStale: false,
      isInvalidated: false,
      data: { fuelCells: 12 },
    });
  });

  it('repairs the typo on a later focus, with a fetch of no origin, under the default staleTime', () => {
    const [click, refocused] = waitsOf(defaultStale);
    expect(steps(click)).toEqual(steps(waitsOf(typo)[0]));
    expect(steps(refocused)).toEqual(['["stock"] fetch', '["stock"] success']);
    expect(refocused[0].origin).toBeUndefined();
    expect(refocused[1].changes).toContainEqual(expect.objectContaining({ before: 12, after: 11 }));
    expect(defaultStale.screen[2]).toBe(
      'screen after the window regained focus: Fuel cells in stock: 11',
    );
  });

  it('reads the lagging read as a refetch whose success changes no data', () => {
    const [click] = waitsOf(lagging);
    expect(steps(click)).toEqual([
      'mutations added',
      'mutations pending',
      'calls invalidateQueries',
      '["stock"] invalidate',
      '["stock"] fetch',
      '["stock"] success',
      'mutations success',
    ]);
    expect(click[4].origin).toBe('invalidateQueries');
    expect(click[5].changes?.some((change) => /\.data(\.|$)/.test(change.path))).toBe(false);
    expect(click[6].changes).toContainEqual(
      expect.objectContaining({ after: { item: 'fuel-cell', left: 11 } }),
    );
  });

  it('reads the refusal as a mutation error, with no invalidation and no error event', () => {
    const [click] = waitsOf(soldOut);
    expect(steps(click)).toEqual(['mutations added', 'mutations pending', 'mutations error']);
    const statuses = soldOut.calls.filter((call) => call.tool === 'status');
    expect(statuses[statuses.length - 1].result.errorEvents).toBe(0);
  });

  it('reads the fix in order: matched 1, invalidate, fetch, success, then the mutation', () => {
    const [click] = waitsOf(fixed);
    expect(steps(click).slice(2)).toEqual([
      'calls invalidateQueries',
      '["stock"] invalidate',
      '["stock"] fetch',
      '["stock"] success',
      'mutations success',
    ]);
    expect(click[2].action?.matched).toBe(1);
    expect(click[5].changes).toContainEqual(expect.objectContaining({ before: 12, after: 11 }));
  });
});

describe('the stock badge of the article', () => {
  // Mounted here rather than through page.mjs, which turns a session on outside production
  async function reserveOnce(Stock: (props: never) => unknown): Promise<string> {
    const { JSDOM } = await import('jsdom');
    const dom = new JSDOM('<!doctype html><div id="root"></div>');
    Object.assign(globalThis, {
      window: dom.window,
      document: dom.window.document,
      IS_REACT_ACT_ENVIRONMENT: true,
    });
    const { act, createElement } = await import('react');
    const { createRoot } = await import('react-dom/client');
    const { QueryClientProvider } = await import('@tanstack/react-query');
    const { makeClient } = await import('./client.ts');
    const { makeServer } = await import('./server.ts');
    const queryClient = makeClient();
    const root = createRoot(dom.window.document.getElementById('root') as HTMLElement);
    const pause = (milliseconds: number) =>
      act(async () => {
        await new Promise((done) => setTimeout(done, milliseconds));
      });
    await act(async () => {
      root.render(
        createElement(
          QueryClientProvider,
          { client: queryClient },
          createElement(Stock as never, { server: makeServer() } as never),
        ),
      );
    });
    await pause(300);
    await act(async () => {
      dom.window.document
        .querySelector('[data-testid="reserve"]')
        ?.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
    });
    await pause(600);
    const shown = dom.window.document.querySelector('[data-testid="badge"]')?.textContent ?? '';
    await act(async () => {
      root.unmount();
    });
    queryClient.clear();
    return shown;
  }

  it('keeps 12 with the typo and shows 11 with the fix', async () => {
    const { Stock: TypoStock } = await import('./stock-typo.tsx');
    const { Stock: FixedStock } = await import('./stock.tsx');
    expect(await reserveOnce(TypoStock as never)).toBe('Fuel cells in stock: 12');
    expect(await reserveOnce(FixedStock as never)).toBe('Fuel cells in stock: 11');
  });
});
