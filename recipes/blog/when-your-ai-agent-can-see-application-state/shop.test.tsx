// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import React, { act, type ComponentType } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { releaseOfSource } from '../../../docs/scripts/blog-release.mjs';

/**
 * What "What Happens When Your AI Coding Agent Can Actually See Your Application State?" says of
 * its capture holds, and these files are the ones the capture ran: each version of the shop
 * prints, clicked here as the capture clicked it, what the capture says its screen showed.
 */
interface Change {
  path: string;
  before?: unknown;
  after?: unknown;
}

interface Event {
  action?: { type: string };
  changes?: Change[];
}

interface Call {
  tool: string;
  result: {
    events?: Event[];
    timedOut?: boolean;
    eventsHeld?: number;
    errorEvents?: number;
    connected?: boolean;
  };
}

interface Run {
  app: string;
  screen: string[];
  calls: Call[];
}

type RunName =
  'bug' | 'store' | 'button' | 'fixed' | 'feature' | 'testBefore' | 'testFixed' | 'testFeature';

const readHere = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const capture = JSON.parse(
  readHere(
    '../../../docs/.vitepress/theme/blog/articles/when-your-ai-agent-can-see-application-state/captured/capture.json',
  ),
) as { capturedWith: { release: string }; runs: Record<RunName, Run> };

const callsOf = (run: Run, tool: string) => run.calls.filter((call) => call.tool === tool);
const eventsOf = (run: Run) => callsOf(run, 'wait_for_event')[0].result.events ?? [];
const FUEL_CELL = { id: 'fuel-cell', name: 'Fuel cell', price: 40, qty: 1 };

describe('the capture the article reads', () => {
  it('was made with the release whose source this is', () => {
    expect(capture.capturedWith.release).toBe(releaseOfSource());
  });

  it('shows the click putting the fuel cell in the store while the badge stays at 0', () => {
    const { bug } = capture.runs;
    expect(callsOf(bug, 'status')[0].result.eventsHeld).toBe(1);
    expect(eventsOf(bug)).toMatchObject([
      { action: { type: 'addItem' }, changes: [{ path: 'Cart.items[0]', after: FUEL_CELL }] },
    ]);
    expect(bug.screen).toEqual(['screen: badge 0, total $0.00', 'screen: badge 0, total $40.00']);
  });

  it('shows a second named write that changed nothing when the store replaces its list', () => {
    const { store } = capture.runs;
    const [first, second] = eventsOf(store);
    expect(eventsOf(store)).toHaveLength(2);
    expect(first.changes).toEqual([{ path: 'Cart.items[0]', after: FUEL_CELL }]);
    expect(second).toMatchObject({ action: { type: 'addItem' } });
    expect(second.changes).toBeUndefined();
    expect(store.screen.at(-1)).toBe('screen: badge 1, total $40.00');
  });

  it('shows no event, a timeout and only the first report when the button is not wired', () => {
    const { button } = capture.runs;
    expect(callsOf(button, 'wait_for_event')[0].result).toMatchObject({
      events: [],
      timedOut: true,
    });
    expect(callsOf(button, 'status')[1].result).toMatchObject({
      eventsHeld: 1,
      errorEvents: 0,
      connected: true,
    });
    expect(button.screen.at(-1)).toBe('screen: badge 0, total $0.00');
  });

  it('shows the same event after the fix, and the badge following it', () => {
    const { fixed } = capture.runs;
    expect(eventsOf(fixed)).toMatchObject([
      { action: { type: 'addItem' }, changes: [{ path: 'Cart.items[0]', after: FUEL_CELL }] },
    ]);
    expect(fixed.screen.at(-1)).toBe('screen: badge 1, total $40.00');
  });

  it('shows the coupon going in and nothing else, and the total dropping by 10%', () => {
    const { feature } = capture.runs;
    expect(eventsOf(feature)).toMatchObject([
      {
        action: { type: 'coupon/applied' },
        changes: [{ path: 'Cart.coupon', before: null, after: 'ORBIT10' }],
      },
    ]);
    expect(feature.screen.slice(-2)).toEqual([
      'screen: badge 1, total $40.00',
      'screen: badge 1, total $36.00',
    ]);
  });

  it('has the regression test fail before the fix and pass after it, and both feature tests pass', () => {
    const { testBefore, testFixed, testFeature } = capture.runs;
    expect(testBefore.screen).toContain("  '0' !== '1'");
    expect(testBefore.screen).toContain('ℹ fail 1');
    expect(testFixed.screen).toEqual(expect.arrayContaining(['ℹ pass 1', 'ℹ fail 0']));
    expect(testFeature.screen).toEqual(expect.arrayContaining(['ℹ pass 2', 'ℹ fail 0']));
  });
});

describe('the shop of the article', () => {
  const globals = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
  globals.IS_REACT_ACT_ENVIRONMENT = true;
  let root: Root | undefined;

  afterEach(() => {
    act(() => root?.unmount());
    document.body.innerHTML = '';
  });

  const read = (name: string) => document.querySelector(`[data-shop="${name}"]`)?.textContent;
  const screen = () => `screen: badge ${read('badge')}, total ${read('total')}`;
  const click = (name: string) =>
    act(async () => (document.querySelector(`[data-shop="${name}"]`) as HTMLElement).click());

  /** Opens a version of the shop and plays its run's clicks: what its screen showed, in order. */
  async function play(Shop: ComponentType, clicks: () => Promise<void>): Promise<string[]> {
    const host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    await act(async () => root?.render(<Shop />));
    const shown = [screen()];
    await clicks();
    return [...shown, screen()];
  }

  it('prints what the capture printed, for every version that was clicked once', async () => {
    const versions = {
      bug: (await import('./app-before/Shop.tsx')).Shop,
      button: (await import('./app-button-bug/Shop.tsx')).Shop,
      fixed: (await import('./app-fixed/Shop.tsx')).Shop,
    };
    for (const [name, Shop] of Object.entries(versions)) {
      expect(capture.runs[name as RunName].app).toMatch(/\/Shop\.tsx$/);
      expect(await play(Shop, () => click('add'))).toEqual(capture.runs[name as RunName].screen);
      act(() => root?.unmount());
    }
  });

  it('prints what the capture printed when the store replaces its list and is clicked twice', async () => {
    const { Shop } = await import('./app-store-bug/Shop.tsx');
    const shown = await play(Shop, async () => {
      await click('add');
      await click('add');
    });
    expect(shown).toEqual(capture.runs.store.screen);
  });

  it('prints what the capture printed when the coupon is applied', async () => {
    const { Shop } = await import('./app-feature/Shop.tsx');
    const shown = await play(Shop, () => click('add'));
    const field = document.querySelector('[data-shop="coupon"]') as HTMLInputElement;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(
        field,
        'ORBIT10',
      );
      field.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await click('apply');
    expect([...shown, screen()]).toEqual(capture.runs.feature.screen);
  });
});
