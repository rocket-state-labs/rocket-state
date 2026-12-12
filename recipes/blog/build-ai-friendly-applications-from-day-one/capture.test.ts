import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { releaseOfSource } from '../../../docs/scripts/blog-release.mjs';

/**
 * What "How to Build AI-Friendly Applications From Day One" says of its capture holds, and these
 * files are the ones the capture ran: the save is two named writes and what they woke, the sprawl's
 * copy has no removal and no origin and its unlabelled pod reports nothing, the token is kept and
 * the email sent, the refusal and the uncaught error are events, the app with no handler of its
 * own reports nothing, the production bundle has no sender, and the tests pass.
 */
interface Event {
  type: string;
  origin?: string;
  triggeredBy?: string[];
  action?: Record<string, unknown>;
  changes?: Array<{ path: string; before?: unknown; after?: unknown; removed?: boolean }>;
}

interface Run {
  screen: string[];
  calls: Array<{ tool: string; result: unknown }>;
}

const readHere = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const capture = JSON.parse(
  readHere(
    '../../../docs/.vitepress/theme/blog/articles/build-ai-friendly-applications-from-day-one/captured/capture.json',
  ),
) as { capturedWith: { release: string }; runs: Record<string, Run> };

const resultsOf = <Result>(name: string, tool: string) =>
  capture.runs[name].calls
    .filter((call) => call.tool === tool)
    .map((call) => call.result as Result);
const waits = (name: string) =>
  resultsOf<{ events: Event[] }>(name, 'wait_for_event').map((result) => result.events);

describe('the capture the article reads', () => {
  it('was made with the release whose source this is', () => {
    expect(capture.capturedWith.release).toBe(releaseOfSource());
  });

  it('reports the save as two named writes, then what they woke', () => {
    const [, , , saved] = waits('transcript');
    expect(saved.map((event) => event.type)).toEqual([
      'pod/Cart',
      'pod/Cart',
      'computedPod/Cart item count',
      'satellite/Cart badge',
      'computedPod/Cart total',
      'satellite/Cart total label',
    ]);
    expect(saved.slice(0, 2).every((event) => event.origin === 'saveForLater')).toBe(true);
  });

  it('shows the copy as an addition with no origin, and nothing of the unlabelled pod', () => {
    const [heart] = waits('sprawl')[2];
    expect(heart).toEqual({
      ...heart,
      type: 'pod/Cart',
      changes: [{ path: 'Cart.savedForLater[1]', after: 'antenna' }],
    });
    expect(heart.origin).toBeUndefined();
    const [state] = resultsOf<{ state: Record<string, unknown> }>('sprawl', 'get_state');
    expect(Object.keys(state.state)).toEqual(['Cart']);
  });

  it('keeps the token in the app and sends the email', () => {
    const [signIn] = waits('transcript')[4];
    expect(signIn.changes?.[0]?.after).toEqual({
      user: 'ada',
      email: 'ada@example.test',
      accessToken: { __type: 'Redacted' },
    });
  });

  it('reports the refusal in the state and as a broadcast', () => {
    const [written, told] = waits('transcript')[0];
    expect(written.origin).toBe('checkout');
    expect(told).toEqual(
      expect.objectContaining({ type: 'broadcast/checkout refused', origin: 'checkout' }),
    );
  });

  it('reports the uncaught error only where the app kept a handler', () => {
    expect(
      resultsOf<{ events: Event[] }>('crash', 'list_events')[0].events.map((event) => event.type),
    ).toEqual(['error/uncaught']);
    expect(capture.runs['crash-nohandler'].screen).toContain('the app exited with code 1');
    expect(resultsOf<{ events: Event[] }>('crash-nohandler', 'list_events')[0].events).toEqual([]);
  });

  it('reports the Zustand save as one event under its name', () => {
    const events = waits('zustand')[0];
    expect(events.filter((event) => event.action?.type === 'cart/saveForLater')).toHaveLength(1);
  });

  it('leaves the sender out of the production bundle', () => {
    const [development, production] = capture.runs.bundles.screen
      .filter((line) => line.startsWith('{'))
      .map((line) => JSON.parse(line));
    expect(development.events).toBeGreaterThan(0);
    expect(development.address).toBeGreaterThan(0);
    expect(production).toEqual(
      expect.objectContaining({ events: 0, address: 0, redact: 0, deadBranch: true }),
    );
  });

  it('has every test pass, in both carts', () => {
    expect(capture.runs.tests.screen.filter((line) => line.startsWith('ℹ fail '))).toEqual([
      'ℹ fail 0',
      'ℹ fail 0',
    ]);
  });
});
