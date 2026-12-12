// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import React, { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { createShop } from './app.jsx';
import { outline, type } from './page.mjs';
import { releaseOfSource } from '../../../docs/scripts/blog-release.mjs';

/**
 * What "The Missing Feedback Loop in AI-Assisted Software Engineering" says of its capture holds,
 * and this shop is the one the capture ran: each fault, played here as the capture played it,
 * leaves the page the capture says it left.
 */
interface Change {
  path: string;
  before?: unknown;
  after?: unknown;
}

interface Event {
  action?: { type: string; forQuery?: string };
  changes?: Change[];
}

interface Run {
  app: string;
  screen: string[];
  calls: Array<{ tool: string; result: Record<string, unknown> & { events?: Event[] } }>;
}

const readHere = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const capture = JSON.parse(
  readHere(
    '../../../docs/.vitepress/theme/blog/articles/missing-feedback-loop-in-ai-assisted-engineering/captured/capture.json',
  ),
) as { capturedWith: { release: string }; runs: Record<string, Run> };

const resultsOf = (run: Run, tool: string) =>
  run.calls.filter((call) => call.tool === tool).map((call) => call.result);
const eventsOf = (run: Run) => resultsOf(run, 'wait_for_event')[0].events ?? [];
const labelsOf = (status: Record<string, unknown>) =>
  (status.labels as Array<{ label: string }>).map((each) => each.label);

/** The page outline a run printed at a moment, as one string. */
function pageOf(run: Run, moment: string): string {
  const start = run.screen.indexOf(`# page ${moment}`) + 1;
  const end = run.screen.findIndex((line, index) => index >= start && line.startsWith('# page '));
  return run.screen.slice(start, end < 0 ? undefined : end).join('\n');
}

const testsOf = (fault: string) => capture.runs[`tests-${fault}`].screen;

describe('the capture the article reads', () => {
  it('was made with the release whose source this is', () => {
    expect(capture.capturedWith.release).toBe(releaseOfSource());
  });

  it('shows the same empty answer for the coupon and the Remove button, and nothing that holds 15', () => {
    const { walkthrough } = capture.runs;
    const [coupon, remove] = resultsOf(walkthrough, 'wait_for_event');
    expect(coupon).toMatchObject({ events: [], timedOut: true });
    expect(remove).toMatchObject({ events: [], timedOut: true });
    expect(resultsOf(walkthrough, 'find_in_state')[0].matches).toEqual([]);
    expect(labelsOf(resultsOf(walkthrough, 'status')[0])).toEqual(['Shop']);
  });

  it('reads the coupon at 15 once it is reported, while the page still shows $40', () => {
    const { walkthrough } = capture.runs;
    expect(resultsOf(walkthrough, 'get_state')[0].state).toEqual({ percent: 15 });
    expect(labelsOf(resultsOf(walkthrough, 'status')[1])).toEqual(['Coupon', 'Shop']);
    for (const moment of ['before', 'after', 'still'])
      expect(pageOf(walkthrough, moment)).toContain('Total: $40');
  });

  it('shows the late answer for "ro" rewriting the results after the answer for "roc"', () => {
    const events = eventsOf(capture.runs.lateAnswer);
    expect(events).toHaveLength(4);
    expect(events[2].action).toEqual({ type: 'search/resultsLoaded', forQuery: 'roc' });
    expect(events[3].action).toEqual({ type: 'search/resultsLoaded', forQuery: 'ro' });
    expect(events[3].changes?.every((change) => change.path.startsWith('Shop.results'))).toBe(true);
    expect(pageOf(capture.runs.lateAnswer, 'after')).toContain('value="roc"');
    expect(pageOf(capture.runs.lateAnswer, 'after')).toContain('listitem "rod end"');
  });

  it('shows the store holding 2 while the line says x1 and the total is for two', () => {
    expect(eventsOf(capture.runs.staleCopy)).toMatchObject([
      {
        action: { type: 'cart/qtyAdded' },
        changes: [{ path: 'Shop.items[0].qty', before: 1, after: 2 }],
      },
    ]);
    expect(pageOf(capture.runs.staleCopy, 'after')).toMatch(/fuel-cell x1[\s\S]*Total: \$80/);
  });

  it('shows no event for the coupon outside the store or the Remove button, and one once the coupon is reported', () => {
    expect(resultsOf(capture.runs.outsideStore, 'wait_for_event')[0]).toMatchObject({
      events: [],
      timedOut: true,
    });
    expect(resultsOf(capture.runs.notWired, 'wait_for_event')[0]).toMatchObject({
      events: [],
      timedOut: true,
    });
    expect(eventsOf(capture.runs.outsideStoreReported)).toMatchObject([
      { changes: [{ path: 'Coupon.percent', before: 0, after: 15 }] },
    ]);
  });

  it('has every test pass with no fault, and one fail with each fault on', () => {
    expect(testsOf('none')).toEqual(expect.arrayContaining(['ℹ pass 5', 'ℹ fail 0']));
    for (const fault of ['lateAnswer', 'staleCopy', 'outsideStore', 'notWired']) {
      expect(testsOf(fault), fault).toEqual(expect.arrayContaining(['ℹ pass 4', 'ℹ fail 1']));
    }
    expect(testsOf('lateAnswer').find((line) => line.includes('typing "roc" lists'))).toMatch(/^✔/);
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

  const button = (name: string) =>
    [...document.querySelectorAll('button')].find(
      (each) => each.textContent === name,
    ) as HTMLButtonElement;

  async function open(faults: string[]) {
    const { Shop } = createShop(new Set(faults));
    const host = document.createElement('div');
    document.body.append(host);
    root = createRoot(host);
    await act(async () => root?.render(<Shop />));
  }

  it('leaves the page the capture says each clicked fault left', async () => {
    const clicked = {
      staleCopy: 'Add one',
      outsideStore: 'Apply LAUNCH15',
      notWired: 'Remove',
      outsideStoreReported: 'Apply LAUNCH15',
    };
    for (const [fault, action] of Object.entries(clicked)) {
      await open([fault]);
      await act(async () => button(action).click());
      expect(outline(), fault).toBe(pageOf(capture.runs[fault], 'after'));
      act(() => root?.unmount());
      document.body.innerHTML = '';
    }
  });

  it('leaves the page the capture says the late answer left', async () => {
    await open(['lateAnswer']);
    const input = document.querySelector('input') as HTMLInputElement;
    await act(async () => type(input, 'ro'));
    await new Promise((done) => setTimeout(done, 50));
    await act(async () => type(input, 'roc'));
    await act(async () => new Promise((done) => setTimeout(done, 700)));
    expect(outline()).toBe(pageOf(capture.runs.lateAnswer, 'after'));
  });
});
