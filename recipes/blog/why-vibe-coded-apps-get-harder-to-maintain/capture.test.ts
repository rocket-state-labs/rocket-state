import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { format, resolveConfig } from 'prettier';
import { describe, expect, it } from 'vitest';
import { releaseOfSource } from '../../../docs/scripts/blog-release.mjs';

/**
 * What "Why Vibe-Coded Apps Become Harder to Maintain as They Grow" says of its capture holds, and
 * these files are the ones the capture ran: the broken checkout falls behind on a quantity change
 * and its Checkout store stays silent, the repaired one keeps no total, the unlabelled one shows
 * no Checkout at all, the engine's version reports the write and what it woke, and the tests fail
 * and pass where the article says.
 */
interface Event {
  type: string;
  origin?: string;
  triggeredBy?: string[];
  action?: { type: string };
  changes?: Array<{ path: string; before?: unknown; after?: unknown }>;
}

interface Run {
  screen: string[];
  calls: Array<{ tool: string; result: unknown }>;
}

const readHere = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const capture = JSON.parse(
  readHere(
    '../../../docs/.vitepress/theme/blog/articles/why-vibe-coded-apps-get-harder-to-maintain/captured/capture.json',
  ),
) as { capturedWith: { release: string }; runs: Record<string, Run> };

const resultsOf = <Result>(name: string, tool: string) =>
  capture.runs[name].calls
    .filter((call) => call.tool === tool)
    .map((call) => call.result as Result);
const waits = (name: string) =>
  resultsOf<{ events: Event[]; timedOut: boolean }>(name, 'wait_for_event');

describe('the capture the article reads', () => {
  it('was made with the release whose source this is', () => {
    expect(capture.capturedWith.release).toBe(releaseOfSource());
  });

  it('shows the broken panel fall behind on the quantity change', () => {
    const last = capture.runs['evidence-before'].screen.at(-1);
    expect(last).toMatch(/panel shows \$47\.00\s+by hand \$79\.00$/);
    expect(capture.runs['evidence-after'].screen.at(-1)).toMatch(
      /panel shows \$79\.00\s+by hand \$79\.00$/,
    );
  });

  it('shows the cart written and the checkout silent, before and after the repair', () => {
    for (const name of ['evidence-before', 'evidence-after']) {
      const [any, checkout] = waits(name);
      expect(any.events.map((event) => event.action?.type)).toEqual(['cart/quantitySet']);
      expect(checkout).toEqual(expect.objectContaining({ events: [], timedOut: true }));
    }
  });

  it('finds a stored total before the repair and none after it', () => {
    const [before] = resultsOf<{ matches: Array<{ path: string }> }>(
      'evidence-before',
      'find_in_state',
    );
    expect(before.matches.map((match) => match.path)).toEqual([
      'Checkout.subtotal',
      'Checkout.total',
    ]);
    expect(resultsOf<{ matches: unknown[] }>('evidence-after', 'find_in_state')[0].matches).toEqual(
      [],
    );
  });

  it('shows no Checkout when its store has no reporter', () => {
    expect(resultsOf<string>('evidence-unlabelled', 'get_state')[0]).toBe(
      'Nothing at "Checkout". Labels: Cart',
    );
  });

  it('reports the write, the summary and the panel on the engine', () => {
    const [write, summary, panel] = waits('pods')[0].events;
    expect(write).toEqual(expect.objectContaining({ type: 'pod/Cart', origin: 'QuantityStepper' }));
    expect(summary).toEqual(
      expect.objectContaining({ type: 'computedPod/Summary', triggeredBy: ['Cart'] }),
    );
    expect(summary.changes).toContainEqual({ path: 'Summary.total', before: 4700, after: 7900 });
    expect(panel).toEqual(
      expect.objectContaining({ type: 'satellite/Checkout panel', triggeredBy: ['Summary'] }),
    );
  });

  it('has four of five tests pass on the broken code, and every test after the repair', () => {
    const screen = capture.runs.tests.screen.join('\n');
    const [before, after] = screen.split('# SHOP=./shop-after.mjs');
    expect(before).toMatch(/ℹ tests 5\n[\s\S]*ℹ pass 4\nℹ fail 1/);
    expect(after).toMatch(/ℹ pass 9\nℹ fail 0/);
  });
});

describe('the checkout of the article', () => {
  it('differs from its unlabelled copy by the Checkout reporter alone', async () => {
    const isMarker = (line: string) => /#(end)?region/.test(line);
    const labelled = readHere('./shop-before.mjs')
      .split('\n')
      .filter((line) => !isMarker(line))
      .join('\n');
    const [, ...unlabelled] = readHere('./shop-before-unlabelled.mjs').split('\n');
    const [, ...withoutReporter] = labelled
      .replace("zustandReporter({ identify: 'Checkout' })", '')
      .split('\n');
    const config = await resolveConfig(
      fileURLToPath(new URL('./shop-before.mjs', import.meta.url)),
    );
    expect(await format(withoutReporter.join('\n'), { ...config, parser: 'babel' })).toBe(
      unlabelled.join('\n'),
    );
  });
});
