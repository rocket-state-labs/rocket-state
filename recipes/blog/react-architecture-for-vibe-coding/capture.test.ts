import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { releaseOfSource } from '../../../docs/scripts/blog-release.mjs';

/**
 * What "The Best React Architecture for Vibe Coding" says of its capture holds, and these files are
 * the ones the capture ran: the slice's tests pass, a click reports its write and what it woke, a
 * refused request is state and not an error, the token stays in the app, only the pieces that read
 * the cart render, a production bundle carries no session, writes from outside do not compile, and
 * the Zustand and TanStack Query version reports what the article's table says.
 */
interface Event {
  type: string;
  origin?: string;
  triggeredBy?: string[];
  action?: { type?: string; status?: string };
  changes?: Array<{ path: string; before?: unknown; after?: unknown }>;
}

interface Run {
  screen: string[];
  calls: Array<{ tool: string; result: unknown }>;
}

const readHere = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const capture = JSON.parse(
  readHere(
    '../../../docs/.vitepress/theme/blog/articles/react-architecture-for-vibe-coding/captured/capture.json',
  ),
) as { capturedWith: { release: string }; runs: Record<string, Run> };

const resultsOf = <Result>(name: string, tool: string) =>
  capture.runs[name].calls
    .filter((call) => call.tool === tool)
    .map((call) => call.result as Result);
const jsonLines = (name: string) =>
  capture.runs[name].screen
    .filter((line) => line.startsWith('{'))
    .map((line) => JSON.parse(line) as Record<string, unknown>);

describe('the capture the article reads', () => {
  it('was made with the release whose source this is', () => {
    expect(capture.capturedWith.release).toBe(releaseOfSource());
  });

  it('has every test of the slice pass', () => {
    expect(capture.runs.tests.screen).toContain('ℹ fail 0');
  });

  it('reports the catalog loading, then succeeding', () => {
    const [, finished] = resultsOf<{ events: Event[] }>('ok', 'list_events');
    expect(finished.events.map((event) => event.action?.status)).toEqual(['loading', 'success']);
  });

  it('reports the second click as one write and the four reactions it woke, in order', () => {
    const [, second] = resultsOf<{ events: Event[] }>('ok', 'wait_for_event');
    expect(second.events.map((event) => event.type)).toEqual([
      'pod/Cart',
      'computedPod/Item count',
      'computedPod/Cart total',
      'Satellite/Cart badge',
      'Satellite/Cart total view',
    ]);
    expect(second.events[0].origin).toBe('cart/addToCart');
    expect(second.events[0].changes).toEqual([
      { path: 'Cart.lines[0].quantity', before: 1, after: 2 },
    ]);
  });

  it('keeps a refused request as state, not as an error', () => {
    const [state] = resultsOf<{
      values: { Catalog: { isReady: boolean } };
      notFound: Record<string, string>;
    }>('fail', 'get_state');
    expect(state.values.Catalog.isReady).toBe(false);
    expect(state.notFound.Cart).toMatch(/^Nothing at "Cart"/);
    expect(resultsOf<{ errorEvents: number }>('fail', 'status').at(-1)?.errorEvents).toBe(0);
  });

  it('keeps the token in the app', () => {
    const [, signedIn] = resultsOf<{ state: { accessToken: unknown } }>('ok', 'get_state');
    expect(signedIn.state.accessToken).toEqual({ __type: 'Redacted' });
    expect(resultsOf<{ matches: unknown[] }>('ok', 'find_in_state')[0].matches).toEqual([]);
  });

  it('renders only what read the cart, and nothing when another feature changes', () => {
    const rows = jsonLines('renders');
    for (const row of rows) expect(row.ProductList).toBe(0);
    expect(rows.at(-1)).toEqual(
      expect.objectContaining({ CartBadge: 0, CartPanel: 0, CartTotal: 0 }),
    );
  });

  it('leaves the session out of a production bundle', () => {
    const [development, production, minified] = jsonLines('production');
    expect(development).toEqual(
      expect.objectContaining({ serverAddress: true, sender: true, bridge: true }),
    );
    expect(production).toEqual(expect.objectContaining({ serverAddress: false, deadBranch: true }));
    expect(minified).toEqual(
      expect.objectContaining({
        serverAddress: false,
        sender: false,
        bridge: false,
        podLabels: true,
      }),
    );
  });

  it('refuses three writes from outside at compile time', () => {
    expect(
      capture.runs.negative.screen.filter((line) => line.includes('error TS2339')),
    ).toHaveLength(3);
  });

  it('reports the Zustand and TanStack Query version without reactions', () => {
    const [waited] = resultsOf<{ events: Event[] }>('alt', 'wait_for_event');
    const queries = waited.events.filter((event) => event.type.startsWith('tanstackQuery/'));
    expect(queries.map((event) => event.action?.type)).toEqual(
      expect.arrayContaining(['added', 'fetch', 'success']),
    );
    expect(waited.events.find((event) => event.type === 'zustand/Cart')?.action).toEqual({
      type: 'cart/addToCart',
    });
    expect(waited.events.every((event) => event.triggeredBy === undefined)).toBe(true);
  });
});
