import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { mountApp } from './mountApp.tsx';
import { releaseOfSource } from '../../../docs/scripts/blog-release.mjs';

/**
 * What "Stop Making Your AI Coding Agent Guess" says of its capture holds, and these files are the
 * ones the capture mounted: the page starts at $80.00 and stays there after the tick, the store
 * holds the tick, three events came after the cursor and one touched `Order.express`, the same
 * event appears after the patch, and the patch adds one dependency. Nothing reports anywhere:
 * the store enables reporting only when the capture passes a port.
 */
interface Event {
  type: string;
  action?: { type: string };
  changed?: string[];
  changes?: Array<{ path: string; before?: unknown; after?: unknown }>;
}

interface Run {
  app: string;
  screen: string[];
  calls: Array<{
    tool: string;
    args: { path?: string };
    result: { events?: Event[]; values?: Record<string, unknown> };
  }>;
}

const readHere = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const capture = JSON.parse(
  readHere(
    '../../../docs/.vitepress/theme/blog/articles/stop-making-your-ai-agent-guess/captured/capture.json',
  ),
) as { capturedWith: { release: string }; runs: Record<'app' | 'fixed', Run> };

const listOf = (run: Run, byPath: boolean) =>
  run.calls.find((call) => call.tool === 'list_events' && (call.args.path !== undefined) === byPath)
    ?.result.events ?? [];

describe('the capture the article reads', () => {
  it('was made with the release whose source this is', () => {
    expect(capture.capturedWith.release).toBe(releaseOfSource());
  });

  it('shows the total stuck at $80.00 before the patch and $95.00 after it', () => {
    expect(capture.runs.app.screen).toEqual(['screen: Total $80.00', 'screen: Total $80.00']);
    expect(capture.runs.fixed.screen).toEqual(['screen: Total $80.00', 'screen: Total $95.00']);
  });

  it('reads the tick in the store', () => {
    const state = capture.runs.app.calls.find((call) => call.tool === 'get_state')?.result.values;
    expect(state).toEqual({ 'Order.quantity': 2, 'Order.express': true });
  });

  it('has three events after the cursor, and one that touched Order.express, in both runs', () => {
    for (const run of [capture.runs.app, capture.runs.fixed]) {
      expect(listOf(run, false).map((event) => event.action?.type)).toEqual([
        'order/noteSaved',
        'order/detailsToggled',
        'order/expressChanged',
      ]);
      const [express, ...others] = listOf(run, true);
      expect(others).toEqual([]);
      expect(express.action?.type).toBe('order/expressChanged');
      expect(express.changes).toEqual([{ path: 'Order.express', before: false, after: true }]);
    }
  });
});

describe('the order summary of the article', () => {
  afterEach(() => {
    delete process.env.ROCKET_STATE_PORT;
  });

  it('fails the test before the patch, on the second assertion', async () => {
    const page = await mountApp('app');
    expect(page.text('total')).toBe('Total $80.00');
    await page.click('express');
    expect(page.text('total')).toBe('Total $80.00');
    page.close();
  });

  it('passes it after the patch', async () => {
    const page = await mountApp('app-fixed');
    expect(page.text('total')).toBe('Total $80.00');
    await page.click('express');
    expect(page.text('total')).toBe('Total $95.00');
    page.close();
  });

  it('differs from the patched page by one dependency alone', () => {
    const before = readHere('./app/OrderSummary.tsx').split('\n');
    const after = readHere('./app-fixed/OrderSummary.tsx').split('\n');
    expect(after.filter((line) => !before.includes(line)).map((line) => line.trim())).toEqual([
      'const total = useMemo(() => subtotal + (order.express ? EXPRESS_FEE : 0), [subtotal, order.express]);',
    ]);
    expect(readHere('./app-fixed/orderStore.ts')).toBe(readHere('./app/orderStore.ts'));
  });
});
