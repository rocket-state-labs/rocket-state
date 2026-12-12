import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { mountShop } from './mount.tsx';
import { useCart, useUi } from './stores.ts';
import { releaseOfSource } from '../../../docs/scripts/blog-release.mjs';

/**
 * What "How to Give Cursor Real-Time Visibility Into Your Application State" says of its capture
 * holds, and these files are the ones the capture ran: each drawer, clicked here as the capture
 * clicked it, leaves the page and the render count the capture says it left.
 */
interface Run {
  screen: string[];
  calls: Array<{ tool: string; result: Record<string, unknown> }>;
}

const readHere = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const capture = JSON.parse(
  readHere(
    '../../../docs/.vitepress/theme/blog/articles/cursor-application-state-visibility/captured/capture.json',
  ),
) as {
  capturedWith: { release: string };
  runs: Record<'before' | 'after' | 'missing' | 'testBefore' | 'testAfter', Run>;
};

const resultsOf = (run: Run, tool: string) =>
  run.calls.filter((call) => call.tool === tool).map((call) => call.result);
const printed = (run: Run, start: string) =>
  run.screen.find((line) => line.startsWith(start))?.slice(start.length);

describe('the capture the article reads', () => {
  it('was made with the release whose source this is', () => {
    expect(capture.capturedWith.release).toBe(releaseOfSource());
  });

  it('shows one click giving cart/add, then drawer/opened with Ui.drawerOpen false to true', () => {
    const [wait] = resultsOf(capture.runs.before, 'wait_for_event');
    expect(wait.events).toMatchObject([
      {
        type: 'zustand/Cart',
        action: { type: 'cart/add' },
        changes: [{ path: 'Cart.items[0]', after: 'fuel-cell' }],
      },
      {
        type: 'zustand/Ui',
        action: { type: 'drawer/opened' },
        changes: [{ path: 'Ui.drawerOpen', before: false, after: true }],
      },
    ]);
    expect(resultsOf(capture.runs.before, 'get_state')[0]).toMatchObject({
      values: { Ui: { drawerOpen: true } },
    });
  });

  it('shows the store open and the drawer shut before the fix, and both open after it', () => {
    expect(printed(capture.runs.before, 'page after the click: ')).toBe(
      '{"drawerShown":false,"drawerDataOpen":"false","badge":"1"}',
    );
    expect(printed(capture.runs.after, 'page after the click: ')).toBe(
      '{"drawerShown":true,"drawerDataOpen":"true","badge":"1"}',
    );
    expect(printed(capture.runs.before, 'drawer commits: ')).toBe('["mount"]');
    expect(printed(capture.runs.after, 'drawer commits: ')).toBe('["mount","update","update"]');
    expect(resultsOf(capture.runs.after, 'wait_for_event')[1].events).toMatchObject([
      {
        action: { type: 'drawer/closed' },
        changes: [{ path: 'Ui.drawerOpen', before: true, after: false }],
      },
    ]);
  });

  it('shows the answers of a missing connection, a filter that left the event out, and a quiet wait', () => {
    const statuses = resultsOf(capture.runs.missing, 'status');
    expect(statuses.slice(0, 2).map((status) => status.connected)).toEqual([false, false]);
    expect(statuses[0].hint).toMatch(/port/);
    expect(statuses[2].connected).toBe(true);
    const [filtered, quiet] = resultsOf(capture.runs.missing, 'wait_for_event');
    expect(filtered).toMatchObject({ events: [], timedOut: true });
    expect(filtered.notMatching).toMatch(/the app did act$/);
    expect(quiet).toEqual({ events: [], cursor: quiet.cursor, timedOut: true });
  });

  it('has the drawer test fail before the fix and both pass after it', () => {
    expect(capture.runs.testBefore.screen).toEqual(
      expect.arrayContaining([
        '  AssertionError [ERR_ASSERTION]: the drawer should be shown after the click',
        'ℹ fail 1',
      ]),
    );
    expect(capture.runs.testAfter.screen).toEqual(expect.arrayContaining(['ℹ pass 2', 'ℹ fail 0']));
  });
});

describe('the drawers of the article', () => {
  afterEach(() => {
    useCart.setState(useCart.getInitialState(), true);
    useUi.setState(useUi.getInitialState(), true);
  });

  it('leaves the page and the render count the capture says the buggy drawer left', async () => {
    const { Drawer } = await import('./DrawerBuggy.tsx');
    const page = await mountShop(Drawer);
    await page.click('add-to-cart');
    expect(JSON.stringify(page.readPage())).toBe(
      printed(capture.runs.before, 'page after the click: '),
    );
    expect(JSON.stringify(page.drawerCommits)).toBe(
      printed(capture.runs.before, 'drawer commits: '),
    );
    await page.unmount();
  });

  it('leaves the page and the render count the capture says the fixed drawer left', async () => {
    const { Drawer } = await import('./DrawerFixed.tsx');
    const page = await mountShop(Drawer);
    await page.click('add-to-cart');
    expect(JSON.stringify(page.readPage())).toBe(
      printed(capture.runs.after, 'page after the click: '),
    );
    await page.click('close-drawer');
    expect(JSON.stringify(page.readPage())).toBe(printed(capture.runs.after, 'page after Close: '));
    expect(JSON.stringify(page.drawerCommits)).toBe(
      printed(capture.runs.after, 'drawer commits: '),
    );
    await page.unmount();
  });
});
