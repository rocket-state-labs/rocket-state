import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { releaseOfSource } from '../../../docs/scripts/blog-release.mjs';

/**
 * What "How to Stop Your AI Coding Agent From Breaking Working Features" says of its capture
 * holds, and these files are the ones the capture ran: the same test file in every version, the
 * coupon change and the fix as the article's two diffs show them, the checks failing where the
 * article says they fail, and the replays the article quotes.
 */
interface Event {
  action?: { type: string };
  changes?: Array<{ path: string; before?: unknown; after?: unknown }>;
}

interface Run {
  screen: string[];
  calls: Array<{ tool: string; result: { events?: Event[]; state?: Record<string, unknown> } }>;
}

const readHere = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const capture = JSON.parse(
  readHere(
    '../../../docs/.vitepress/theme/blog/articles/stop-your-ai-agent-from-breaking-working-features/captured/capture.json',
  ),
) as { capturedWith: { release: string }; runs: Record<string, Run> };

const eventsOf = (name: string) =>
  capture.runs[name].calls.find((call) => call.tool === 'wait_for_event')?.result.events ?? [];
const totalsOf = (name: string) =>
  eventsOf(name).map(
    (event) => event.changes?.find((change) => change.path === 'Cart.total')?.after,
  );
const isMarker = (line: string) => /#(end)?region/.test(line);
const linesOf = (path: string) =>
  readHere(path)
    .split('\n')
    .filter((line) => !isMarker(line));
const onlyIn = (path: string, other: string) =>
  linesOf(path)
    .filter((line) => !linesOf(other).includes(line))
    .map((line) => line.trim());

function testOutput(version: string): string {
  const screen = capture.runs.tests.screen.join('\n');
  return screen.split(`# tests in ${version}\n`)[1].split('\n# ')[0];
}

describe('the capture the article reads', () => {
  it('was made with the release whose source this is', () => {
    expect(capture.capturedWith.release).toBe(releaseOfSource());
  });

  it('has the checks pass and fail as the article says, on each cart', () => {
    expect(testOutput('before')).toMatch(/ℹ pass 2\nℹ fail 1/);
    expect(testOutput('before')).toContain('✖ takes 10% off a 40.00 cart');
    expect(testOutput('after')).toContain('✖ holds after every step');
    expect(testOutput('after')).toContain(
      'after [add fuel-cell, apply ORBIT10, remove fuel-cell] the total is -400, expected 0',
    );
    expect(testOutput('fixed')).toMatch(/ℹ pass 3\nℹ fail 0/);
    expect(testOutput('control')).toContain('✖ keeps the totals it always had');
  });

  it('replays the baseline the same on every cart but the control', () => {
    expect(totalsOf('baseline-before')).toEqual([4000, 6500, 4000]);
    expect(totalsOf('baseline-after')).toEqual(totalsOf('baseline-before'));
    expect(totalsOf('baseline-fixed')).toEqual(totalsOf('baseline-before'));
    expect(totalsOf('baseline-control')).not.toEqual(totalsOf('baseline-before'));
  });

  it('shows the last removal leave a full-price total on the changed cart, and not on the fixed one', () => {
    expect(eventsOf('coupon-after').map((event) => event.action?.type)).toEqual([
      'cart/added',
      'cart/added',
      'coupon/applied',
      'cart/removed',
    ]);
    expect(totalsOf('coupon-after').at(-1)).toBe(3350);
    expect(totalsOf('coupon-fixed').at(-1)).toBe(3600);
  });
});

describe('the four carts of the article', () => {
  it('share one test file and one entry', () => {
    for (const version of ['after', 'fixed', 'control']) {
      expect(readHere(`./${version}/cart.test.mjs`)).toBe(readHere('./before/cart.test.mjs'));
      expect(readHere(`./${version}/main.mjs`)).toBe(readHere('./before/main.mjs'));
    }
  });

  it('differ by the change, the fix and the control as the article shows them', () => {
    expect(onlyIn('./before/cart.mjs', './after/cart.mjs')).toEqual([
      '(cart) => ({ items: [...cart.items, item], total: cart.total + item.priceCents }),',
    ]);
    expect(onlyIn('./fixed/cart.mjs', './after/cart.mjs')).toEqual([
      'const items = cart.items.filter((_, position) => position !== index);',
    ]);
    expect(onlyIn('./after/cart.mjs', './fixed/cart.mjs')).toEqual([
      'return {',
      'items: cart.items.filter((_, position) => position !== index),',
      'total: cart.total - cart.items[index].priceCents,',
      '};',
    ]);
    expect(onlyIn('./control/cart.mjs', './after/cart.mjs')).toEqual([
      'const percentOff = COUPON_PERCENT_OFF[coupon] ?? 10;',
    ]);
  });
});
