// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import React, { act, type ComponentType } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { releaseOfSource } from '../../../docs/scripts/blog-release.mjs';

/**
 * What "How to Debug React Applications With Claude Code and MCP" says of its recorded session and
 * of its capture holds, and these files are the ones the session drove: the cart before the fix,
 * clicked here as the session clicked it, shows the total the session read, and the fixed cart
 * the one it read after the fix. The two stores differ by the fix alone.
 */
interface Run {
  screen: string[];
  calls: Array<{ tool: string; result: Record<string, unknown> }>;
}

const readHere = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const article = '../../../docs/.vitepress/theme/blog/articles/debug-react-with-claude-code-and-mcp';
const capture = JSON.parse(readHere(`${article}/captured/capture.json`)) as {
  capturedWith: { release: string };
  runs: Record<'testBefore' | 'testAfter' | 'trouble', Run>;
};
const recorded = {
  before: readHere(`${article}/recorded/transcript-before.md`),
  after: readHere(`${article}/recorded/transcript-after.md`),
};

/** The totals the recorded session's events moved `Cart.totalCents` to, in order. */
const totalsOf = (transcript: string) =>
  [...transcript.matchAll(/"path":"Cart\.totalCents","before":\d+,"after":(\d+)/g)].map((found) =>
    Number(found[1]),
  );

/** The last total the recorded session read on the page. */
const pageTotalOf = (transcript: string) =>
  [...transcript.matchAll(/generic "(Total \$[\d.]+)"/g)].at(-1)?.[1];

describe('the recorded session and the capture the article reads', () => {
  it('was captured with the release whose source this is', () => {
    expect(capture.capturedWith.release).toBe(releaseOfSource());
  });

  it('quotes the transcripts as they are in the recorded folder', () => {
    expect(JSON.parse(readHere(`${article}/captured/recorded.json`))).toEqual(recorded);
  });

  it('shows the last cart/add taking the total to 6500 before the fix, and to 5850 after it', () => {
    expect(totalsOf(recorded.before)).toEqual([4000, 3600, 6500]);
    expect(totalsOf(recorded.after)).toEqual([4000, 3600, 5850]);
    expect(pageTotalOf(recorded.before)).toBe('Total $65.00');
    expect(pageTotalOf(recorded.after)).toBe('Total $58.50');
  });

  it('has the coupon test fail before the fix and every test pass after it', () => {
    expect(capture.runs.testBefore.screen).toEqual(
      expect.arrayContaining(['  6500 !== 5850', 'ℹ pass 2', 'ℹ fail 1']),
    );
    expect(capture.runs.testAfter.screen).toEqual(expect.arrayContaining(['ℹ pass 3', 'ℹ fail 0']));
  });

  it('shows the filter that left the event out, and the store changed in place', () => {
    const waits = capture.runs.trouble.calls
      .filter((call) => call.tool === 'wait_for_event')
      .map((call) => call.result);
    expect(waits[0]).toMatchObject({ events: [], timedOut: true });
    expect(waits[0].notMatching).toMatch(/the app did act$/);
    expect(waits[1]).toMatchObject({ events: [], timedOut: true });
    expect(
      capture.runs.trouble.calls.find((call) => call.tool === 'get_state')?.result.state,
    ).toEqual(['fuel-cell']);
    expect(waits[2].events).toMatchObject([
      {
        changes: [
          { path: 'Cart.items[1]', after: 'helmet' },
          { path: 'Cart.items[2]', after: 'antenna' },
        ],
      },
    ]);
  });

  it('has stores that differ by the fix alone', () => {
    const before = readHere('./app-before/cartStore.ts').split('\n');
    const after = readHere('./app-after/cartStore.ts').split('\n');
    expect(after.filter((line) => !before.includes(line)).map((line) => line.trim())).toEqual([
      '// cartStore.ts: the Orbit Supply cart (the fixed version)',
      'return { items, totalCents: priced(items, cart.coupon) };',
    ]);
  });
});

describe('the cart of the article', () => {
  const globals = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
  globals.IS_REACT_ACT_ENVIRONMENT = true;
  let root: Root | undefined;

  afterEach(() => {
    act(() => root?.unmount());
    document.body.innerHTML = '';
  });

  /** Clicks as the session clicked, and reads the total the page shows. */
  async function totalAfterClicks(CartView: ComponentType): Promise<string | undefined> {
    const host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    await act(async () => root?.render(<CartView />));
    for (const name of ['Add fuel cell', 'Apply ORBIT10', 'Add helmet']) {
      const button = [...document.querySelectorAll('button')].find(
        (each) => each.textContent === name,
      );
      await act(async () => button?.click());
    }
    return document.querySelector('[data-testid="total"]')?.textContent ?? undefined;
  }

  it('shows the total the session read before the fix', async () => {
    const { CartView } = await import('./app-before/CartView.tsx');
    expect(await totalAfterClicks(CartView)).toBe(pageTotalOf(recorded.before));
  });

  it('shows the total the session read after the fix', async () => {
    const { CartView } = await import('./app-after/CartView.tsx');
    expect(await totalAfterClicks(CartView)).toBe(pageTotalOf(recorded.after));
  });
});
