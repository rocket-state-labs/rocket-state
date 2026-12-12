import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { releaseOfSource } from '../../../docs/scripts/blog-release.mjs';

/**
 * What "We Built an MCP Server for Almost Every React State Library" says of its capture holds:
 * one write in eleven stores came back as events of one shape, with the actions and paths the
 * article names, Valtio's after TanStack Query's, and `find_in_state` found the fuel cell once in
 * each store. eleven-stores.mjs is the file the capture ran.
 */
interface StoreEvent {
  type: string;
  action?: { type: string };
  changes?: Array<{ path: string; before?: unknown; after?: unknown }>;
}

interface Call {
  tool: string;
  result: { events?: StoreEvent[]; matches?: Array<{ path: string; value: unknown }> };
}

const readHere = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const capture = JSON.parse(
  readHere(
    '../../../docs/.vitepress/theme/blog/articles/mcp-server-for-every-react-state-library/captured/capture.json',
  ),
) as { capturedWith: { release: string }; runs: { eleven: { app: string; calls: Call[] } } };

const resultOf = (tool: string) =>
  capture.runs.eleven.calls.find((call) => call.tool === tool)?.result ?? {};

describe('the capture the article reads', () => {
  it('was made with the release whose source this is, from eleven-stores.mjs', () => {
    expect(capture.capturedWith.release).toBe(releaseOfSource());
    expect(capture.runs.eleven.app).toMatch(/\/eleven-stores\.mjs$/);
  });

  it('has one event that put the fuel cell in, per store, with the actions the article names', () => {
    const events = resultOf('list_events').events ?? [];
    const placed = events.filter((event) =>
      (event.changes ?? []).some(
        (change) => change.path.endsWith('[0]') || change.path.endsWith('.data'),
      ),
    );
    expect(placed.map((event) => [event.type, event.action?.type])).toEqual([
      ['redux/Redux', 'cart/added'],
      ['zustand/Zustand', 'cart/add'],
      ['mobx/MobX', 'add'],
      ['jotai/Jotai', 'Jotai'],
      ['legend/Legend', undefined],
      ['xstate/XState', 'ADD'],
      ['xstateStore/XStateStore', 'add'],
      ['valtio/Valtio', undefined],
      ['tanstackQuery/Queries ["cart"]', 'success'],
      ['store/OwnStore', 'add'],
      ['pod/Pod', undefined],
    ]);
  });

  it("puts Valtio's event after TanStack Query's first ones", () => {
    const types = (resultOf('list_events').events ?? []).map((event) => event.type);
    expect(types.indexOf('valtio/Valtio')).toBeGreaterThan(
      types.indexOf('tanstackQuery/Queries ["cart"]'),
    );
  });

  it('finds the fuel cell once in each of the eleven stores', () => {
    const matches = resultOf('find_in_state').matches ?? [];
    expect(matches).toHaveLength(11);
    expect(matches.every((match) => match.value === 'fuel-cell')).toBe(true);
    expect(matches.find((match) => match.path.includes('Queries'))?.path).toMatch(
      /\.data\.items\[0\]$/,
    );
  });
});
