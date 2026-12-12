// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import type { StoreApi } from 'zustand/vanilla';
import { afterEach, describe, expect, it } from 'vitest';
import { CatalogList } from './CatalogList.tsx';
import type { Catalog } from './catalog.ts';
import { releaseOfSource } from '../../../docs/scripts/blog-release.mjs';

/**
 * What "How to Debug React Applications With OpenAI Codex" says of its capture holds, and these
 * files are the ones the capture ran: each store, clicked here as the capture clicked it, lists
 * what the capture says the page listed. The two stores differ by the fix alone.
 */
interface Run {
  screen: string[];
  calls: Array<{ tool: string; result: Record<string, unknown> }>;
}

const readHere = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const capture = JSON.parse(
  readHere(
    '../../../docs/.vitepress/theme/blog/articles/debug-react-with-openai-codex/captured/capture.json',
  ),
) as { capturedWith: { release: string }; runs: Record<string, Run> };

const resultsOf = (run: Run, tool: string) =>
  run.calls.filter((call) => call.tool === tool).map((call) => call.result);
const listed = (run: Run, moment: string) =>
  JSON.parse(
    run.screen
      .find((line) => line.startsWith(`page after ${moment}: `))
      ?.replace(`page after ${moment}: `, '') ?? '[]',
  );

describe('the capture the article reads', () => {
  it('was made with the release whose source this is', () => {
    expect(capture.capturedWith.release).toBe(releaseOfSource());
  });

  it('shows the tick removing Catalog.filters.category, and the fix keeping it', () => {
    const [, tick] = resultsOf(capture.runs.investigation, 'wait_for_event');
    expect(tick.events).toMatchObject([
      {
        action: { type: 'filters/inStockToggled' },
        changes: [
          { path: 'Catalog.filters.inStockOnly', before: false, after: true },
          { path: 'Catalog.filters.category', before: 'fuel' },
        ],
      },
    ]);
    expect(resultsOf(capture.runs.investigation, 'get_state')[0].state).toEqual({
      inStockOnly: true,
    });
    const [, fixedTick] = resultsOf(capture.runs.fixed, 'wait_for_event');
    expect(fixedTick.events).toMatchObject([
      { changes: [{ path: 'Catalog.filters.inStockOnly', before: false, after: true }] },
    ]);
    expect(resultsOf(capture.runs.fixed, 'get_state')[0].state).toEqual({
      inStockOnly: true,
      category: 'fuel',
    });
  });

  it('has both tests fail on the store with the bug, for the reasons the article gives, and pass after the fix', () => {
    const before = capture.runs.testBefore.screen.join('\n');
    expect(before).toContain('ℹ fail 2');
    expect(before).toMatch(/-\s+category: 'fuel',/);
    expect(before).toMatch(/'Heat shield'/);
    expect(capture.runs.testAfter.screen).toEqual(expect.arrayContaining(['ℹ pass 2', 'ℹ fail 0']));
  });

  it('has TypeScript in strict mode print nothing for the store with the bug', () => {
    expect(capture.runs.tsc.screen.slice(1)).toEqual(['', 'exit 0']);
  });

  it("shows Codex's own command writing the table the article quotes", () => {
    const { screen } = capture.runs.codex;
    expect(screen).toContain("Added global MCP server 'rocket-state'.");
    expect(screen).toEqual(
      expect.arrayContaining([
        '[mcp_servers.rocket-state]',
        'command = "npx"',
        'args = ["rocket-state", "mcp"]',
      ]),
    );
  });

  it('has stores that differ by the fix alone', () => {
    const before = readHere('./catalog.buggy.ts').split('\n');
    const after = readHere('./catalog.ts').split('\n');
    const isMarker = (line: string) => /#(end)?region/.test(line);
    expect(
      after.filter((line) => !before.includes(line) && !isMarker(line)).map((line) => line.trim()),
    ).toEqual([
      '// catalog.ts: the catalog\'s store, fixed: ticking "In stock only" keeps the other filters.',
      '(state) => ({ filters: { ...state.filters, inStockOnly: !state.filters.inStockOnly } }),',
    ]);
  });
});

describe('the list of the article', () => {
  const globals = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
  globals.IS_REACT_ACT_ENVIRONMENT = true;
  let root: Root | undefined;

  afterEach(() => {
    act(() => root?.unmount());
    document.body.innerHTML = '';
  });

  /** Chooses Fuel, then ticks "In stock only", as the capture did: what the list showed after each. */
  function play(store: StoreApi<Catalog>): string[][] {
    const host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    act(() => root?.render(<CatalogList store={store} />));
    const shown = () => [...host.querySelectorAll('li')].map((item) => item.textContent ?? '');
    const category = host.querySelector('select') as HTMLSelectElement;
    act(() => {
      category.value = 'fuel';
      category.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const afterFuel = shown();
    act(() => (host.querySelector('input') as HTMLInputElement).click());
    return [afterFuel, shown()];
  }

  it('lists what the capture listed with the store with the bug', async () => {
    const { catalog } = await import('./catalog.buggy.ts');
    expect(play(catalog)).toEqual([
      listed(capture.runs.investigation, 'Fuel'),
      listed(capture.runs.investigation, 'In stock only'),
    ]);
  });

  it('lists what the capture listed with the fixed store', async () => {
    const { catalog } = await import('./catalog.ts');
    expect(play(catalog)).toEqual([
      listed(capture.runs.fixed, 'Fuel'),
      listed(capture.runs.fixed, 'In stock only'),
    ]);
  });
});
