import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { releaseOfSource } from '../../../docs/scripts/blog-release.mjs';

/**
 * What "Beyond State Management: Building Applications That AI Can Understand" says of its capture
 * holds, and this file is the one the capture ran: one ordered list across four libraries, a first
 * PAY that changed nothing while the quote was in flight, a second that moved the flow on, and a
 * redaction list that hid the card and sent the bank account until its name was added. Run as a production build
 * would, so nothing reports anywhere.
 */
interface Event {
  id: number;
  msSinceSessionStart: number;
  type: string;
  action?: { type: string };
  origin?: unknown;
  changes?: Array<{ path: string; before?: unknown; after?: unknown }>;
}

interface Run {
  calls: Array<{ tool: string; result: Record<string, unknown> }>;
}

const readHere = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const capture = JSON.parse(
  readHere(
    '../../../docs/.vitepress/theme/blog/articles/applications-ai-can-understand/captured/capture.json',
  ),
) as { capturedWith: { release: string }; runs: Record<'default' | 'checked', Run> };

const resultOf = (run: Run, tool: string) =>
  run.calls.find((call) => call.tool === tool)?.result ?? {};
const eventsOf = (run: Run) => resultOf(run, 'list_events').events as Event[];
const CANARY = 'synthetic-account-0001';
const CARD_NUMBER = '0000 0000 0000 0000';
const holds = (run: Run, text: string) => JSON.stringify(run.calls).includes(text);
const canaryLines = (run: Run) =>
  run.calls
    .flatMap((call) => JSON.stringify(call.result, null, 1).split('\n'))
    .filter((line) => line.includes(CANARY)).length;

describe('the capture the article reads', () => {
  const events = eventsOf(capture.runs.default);
  const pays = events.filter((event) => event.action?.type === 'PAY');
  const at = (action: string) => events.find((event) => event.action?.type === action) as Event;

  it('was made with the release whose source this is', () => {
    expect(capture.capturedWith.release).toBe(releaseOfSource());
  });

  it('reports five labels from four libraries and a broadcast', () => {
    expect(resultOf(capture.runs.default, 'status').labelledPods).toEqual([
      'Cart',
      'Account',
      'Queries calls',
      'Queries mutations',
      'Checkout',
    ]);
    const broadcast = events.find((event) => event.type.startsWith('broadcast/')) as Event;
    expect(broadcast.type).toBe('broadcast/payment handed to provider');
    expect(broadcast.origin).toBe('CheckoutMachine');
  });

  it('has a first PAY that changed nothing while the quote was in flight', () => {
    const [first, second] = pays;
    expect(first.changes).toBeUndefined();
    expect(at('PROCEED').changes).toContainEqual({
      path: 'Checkout.handles[0]',
      before: 'PROCEED',
      after: 'PAY',
    });
    expect(at('fetch').msSinceSessionStart).toBeLessThan(first.msSinceSessionStart);
    expect(at('success').msSinceSessionStart).toBeGreaterThan(first.msSinceSessionStart);
    expect(at('success').msSinceSessionStart).toBeLessThan(second.msSinceSessionStart);
    expect(second.changes).toContainEqual({
      path: 'Checkout.value',
      before: 'shipping',
      after: 'payment',
    });
    expect(resultOf(capture.runs.default, 'get_event').id).toBe(first.id);
  });

  it('sent the bank account with the default list, and none of it with its name added', () => {
    expect(canaryLines(capture.runs.default)).toBeGreaterThan(0);
    expect(canaryLines(capture.runs.checked)).toBe(0);
    expect(resultOf(capture.runs.default, 'find_in_state').matches).toEqual([
      { path: 'Account.payment.bankAccount', on: 'value', value: CANARY },
    ]);
    expect(resultOf(capture.runs.checked, 'find_in_state').matches).toEqual([]);
  });

  it('hid the token and the card both times, and left the redacted change out of the second run', () => {
    const saved = (run: Run) =>
      eventsOf(run).find((event) => event.action?.type === 'account/paymentSaved') as Event;
    for (const run of [capture.runs.default, capture.runs.checked]) {
      const account = (resultOf(run, 'get_state').state as Record<string, Record<string, unknown>>)
        .Account as { accessToken: unknown; payment: Record<string, unknown> };
      expect(account.accessToken).toEqual({ __type: 'Redacted' });
      expect(account.payment.cardNumber).toEqual({ __type: 'Redacted' });
      expect(account.payment.cvc).toEqual({ __type: 'Redacted' });
      expect(holds(run, CARD_NUMBER)).toBe(false);
      expect(holds(run, 'synthetic-token-0001')).toBe(false);
      expect(saved(run)).toBeDefined();
    }
    expect(saved(capture.runs.default).changes).toEqual([
      { path: 'Account.payment.bankAccount', before: '', after: CANARY },
    ]);
    expect(saved(capture.runs.checked).changes).toBeUndefined();
  });
});

describe('the checkout of the article', () => {
  it('refuses the first PAY and pays after the quote', async () => {
    const environment = process.env.NODE_ENV;
    process.env.NODE_ENV = 'production';
    const app = await import('./checkout-app.mjs');
    const steps: unknown[] = [];
    app.checkout.subscribe((snapshot: { value: unknown }) => steps.push(snapshot.value));
    await app.runShopper();
    await new Promise((resolve) => setTimeout(resolve, 900));
    expect(steps.filter((value, index) => value !== steps[index - 1])).toEqual([
      'shipping',
      'payment',
      'paid',
    ]);
    expect(app.cartStore.getState()).toEqual({ items: [], total: 0 });
    process.env.NODE_ENV = environment;
  });
});
