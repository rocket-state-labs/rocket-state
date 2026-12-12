import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { releaseOfSource } from '../../../docs/scripts/blog-release.mjs';

/**
 * What "From User Interaction to Root Cause" says of its capture holds, and these files are the
 * ones the capture ran: the order repeats, the rule fails first after the last write, the flipped
 * run moves the symptom, the fixed run has no last write, the test fails on the bug and passes on
 * the fix, and the fixed files differ by the fix alone. Run as a production build would, so
 * nothing reports anywhere.
 */
interface Change {
  path: string;
  before?: unknown;
  after?: unknown;
}

interface Event {
  type: string;
  msSinceSessionStart: number;
  action?: { type: string };
  changes?: Change[];
}

interface Run {
  app: string;
  screen: string[];
  calls: Array<{ tool: string; result: { events?: Event[]; values?: Record<string, unknown> } }>;
}

type RunName = 'article' | 'repeat2' | 'repeat3' | 'flipped' | 'fixed';

const readHere = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const capture = JSON.parse(
  readHere(
    '../../../docs/.vitepress/theme/blog/articles/from-user-interaction-to-root-cause/captured/capture.json',
  ),
) as { capturedWith: { release: string }; runs: Record<RunName, Run> };

const eventsOf = (name: RunName) =>
  capture.runs[name].calls.find((call) => call.tool === 'wait_for_event')?.result.events ?? [];
const actionsOf = (name: RunName) =>
  eventsOf(name).map((event) => `${event.type} ${event.action?.type ?? ''}`);
const stateOf = (name: RunName) =>
  capture.runs[name].calls.find((call) => call.tool === 'get_state')?.result.values ?? {};

describe('the capture the article reads', () => {
  it('was made with the release whose source this is', () => {
    expect(capture.capturedWith.release).toBe(releaseOfSource());
  });

  it('has the same order of events in the three runs of the same app', async () => {
    expect(actionsOf('repeat2')).toEqual(actionsOf('article'));
    expect(actionsOf('repeat3')).toEqual(actionsOf('article'));
  });

  it('breaks the rule first after the last event, a ui/shippingCopied write from 2 to 1', async () => {
    const { checkRule } = await import('./divergence.mjs');
    const rows = checkRule(eventsOf('article'));
    expect(rows.findIndex((row: { holds: boolean }) => !row.holds)).toBe(rows.length - 1);
    const last = eventsOf('article')[rows.length - 1];
    expect(last.action?.type).toBe('ui/shippingCopied');
    expect(last.changes).toEqual([
      { path: 'Ui.shipping.count', before: 2, after: 1 },
      { path: 'Ui.shipping.cost', before: 9, after: 5 },
    ]);
  });

  it("has a UI store's event before the bad write that changed only the step", () => {
    const events = eventsOf('article');
    const nearest = events
      .slice(0, -1)
      .filter((event) => event.type === 'zustand/Ui')
      .at(-1) as Event;
    expect(nearest.action?.type).toBe('ui/stepChanged');
    expect(nearest.changes?.map((change) => change.path)).toEqual(['Ui.step']);
  });

  it('ends with the cart and the cache right and the UI store wrong', () => {
    const values = stateOf('article');
    expect(values['Cart.items']).toEqual(['fuel-cell', 'antenna']);
    expect((values.Ui as { shipping: unknown }).shipping).toEqual({ count: 1, cost: 5 });
    expect(values['["Queries [\\"shipping\\",1]"].data']).toEqual({ count: 1, cost: 5 });
    expect(values['["Queries [\\"shipping\\",2]"].data']).toEqual({ count: 2, cost: 9 });
  });

  it('moves the wrong stretch when the slow quote is swapped, and heals at the last event', async () => {
    const { checkRule } = await import('./divergence.mjs');
    const holds = checkRule(eventsOf('flipped')).map((row: { holds: boolean }) => row.holds);
    expect(holds.indexOf(false)).toBeLessThan(holds.length - 1);
    expect(holds[holds.length - 1]).toBe(true);
    expect(capture.runs.flipped.screen.at(-1)).toMatch(/total 74$/);
  });

  it('has no last write after the fix, the same events before it, and the rule holding', async () => {
    const { checkRule } = await import('./divergence.mjs');
    expect(actionsOf('fixed')).toEqual(actionsOf('article').slice(0, -1));
    expect(checkRule(eventsOf('fixed')).every((row: { holds: boolean }) => row.holds)).toBe(true);
    expect((stateOf('fixed').Ui as { shipping: unknown }).shipping).toEqual({ count: 2, cost: 9 });
  });
});

describe('the checkout of the article', () => {
  const environment = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.resetModules();
    delete process.env.SLOW_QUOTE_FOR;
  });

  /** What the screen printed when the customer clicked, without the milliseconds the capture adds. */
  async function screenOf(app: string): Promise<string[]> {
    const printed: string[] = [];
    vi.spyOn(console, 'log').mockImplementation((line: string) => printed.push(line));
    vi.useFakeTimers();
    const module = await import(app);
    module.customerClicks();
    await vi.advanceTimersByTimeAsync(2000);
    return printed;
  }
  const withoutTimes = (screen: string[]) => screen.map((line) => line.replace(/^\d+ ms /, ''));

  it('prints what the capture says its screen showed', async () => {
    expect(capture.runs.article.app).toMatch(/\/from-user-interaction-to-root-cause\/app\.mjs$/);
    expect(await screenOf('./app.mjs')).toEqual(withoutTimes(capture.runs.article.screen));
  });

  it('prints the flipped run when the quote for two items is the slow one', async () => {
    process.env.SLOW_QUOTE_FOR = '2';
    expect(await screenOf('./app.mjs')).toEqual(withoutTimes(capture.runs.flipped.screen));
  });

  it('prints the fixed run with the fixed checkout', async () => {
    expect(capture.runs.fixed.app).toMatch(/\/fixed\/app\.mjs$/);
    expect(await screenOf('./fixed/app.mjs')).toEqual(withoutTimes(capture.runs.fixed.screen));
  });

  /** The test of `checkout.test.mjs`, against one checkout: the assertion's error, or none. */
  async function runTheTest(checkoutFile: string): Promise<unknown> {
    const { createCheckout } = await import(checkoutFile);
    const deferred = () => {
      let resolve: (value: unknown) => void = () => {};
      const promise = new Promise((done) => (resolve = done));
      return { promise, resolve };
    };
    const flush = () => new Promise((done) => setImmediate(done));
    const answers: Record<number, ReturnType<typeof deferred>> = { 1: deferred(), 2: deferred() };
    const { cart, ui } = createCheckout({
      fetchShippingQuote: (count: number) => answers[count].promise,
    });
    cart.getState().add('fuel-cell');
    cart.getState().add('antenna');
    answers[2].resolve({ count: 2, cost: 9 });
    await flush();
    answers[1].resolve({ count: 1, cost: 5 });
    await flush();
    try {
      assert.equal(ui.getState().shipping.count, cart.getState().items.length);
      return undefined;
    } catch (error) {
      return error;
    }
  }

  it('fails the test on the buggy file with 1 !== 2, and passes it on the fixed one', async () => {
    const failure = (await runTheTest('./checkout.mjs')) as { actual: number; expected: number };
    expect([failure.actual, failure.expected]).toEqual([1, 2]);
    expect(await runTheTest('./fixed/checkout.mjs')).toBeUndefined();
    expect(readHere('./checkout.test.mjs')).toContain(
      'assert.equal(ui.getState().shipping.count, cart.getState().items.length);',
    );
    process.env.NODE_ENV = environment;
  });

  it('differs from the fixed files by the fix alone', () => {
    const isMarker = (line: string) => /#(end)?region/.test(line);
    const bug = readHere('./checkout.mjs').split('\n');
    const fixed = readHere('./fixed/checkout.mjs').split('\n');
    const onlyFixed = fixed.filter((line) => !bug.includes(line) && !isMarker(line));
    expect(onlyFixed.map((line) => line.trim())).toEqual([
      '// Only the newest request may write: an answer for an older cart stays in',
      '// the cache, unshown.',
      'if (count !== cart.getState().items.length) return;',
    ]);
    expect(readHere('./fixed/app.mjs')).toBe(readHere('./app.mjs'));
  });

  it('has one caller of setShipping, which a search of the action name finds', () => {
    const lines = readHere('./checkout.mjs').split('\n');
    expect(lines.filter((line) => /shippingCopied|setShipping/.test(line))).toHaveLength(2);
    expect(lines.filter((line) => /\.setShipping\(/.test(line))).toHaveLength(1);
  });
});
