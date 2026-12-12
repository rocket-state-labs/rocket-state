import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { initialTransition, transition, type AnyStateMachine } from 'xstate';
import { releaseOfSource } from '../../../docs/scripts/blog-release.mjs';

/**
 * What "How to Debug XState State Machines With AI Coding Agents" says of its capture holds, and
 * these files are the ones the capture ran: the payment event processed with no changes while
 * its type is in `handles`; the misspelled one with no changes and not in `handles`; the store's
 * refused and misspelled events alike; the fixed machine confirming; and the tests failing on
 * the bug and passing on the fix.
 */
interface Event {
  type: string;
  action?: { type: string; amountPaid?: number };
  changes?: Array<{ path: string; before?: unknown; after?: unknown }>;
}

interface Run {
  screen: string[];
  calls: Array<{
    tool: string;
    result: { events?: Event[]; values?: Record<string, Record<string, unknown>> };
  }>;
}

const readHere = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const capture = JSON.parse(
  readHere(
    '../../../docs/.vitepress/theme/blog/articles/debug-xstate-with-ai-coding-agents/captured/capture.json',
  ),
) as { capturedWith: { release: string }; runs: Record<'both' | 'fixed' | 'tests', Run> };

const eventsOf = (run: Run) =>
  run.calls.find((call) => call.tool === 'wait_for_event')?.result.events ?? [];
const stateOf = (run: Run) =>
  run.calls.find((call) => call.tool === 'get_state')?.result.values ?? {};
const machineEvents = eventsOf(capture.runs.both).filter(
  (event) => event.type === 'xstate/Checkout',
);
const storeEvents = eventsOf(capture.runs.both).filter(
  (event) => event.type === 'xstateStore/Checkout store',
);

describe('the capture the article reads', () => {
  it('was made with the release whose source this is', () => {
    expect(capture.capturedWith.release).toBe(releaseOfSource());
  });

  it('reads the payment as processed with no changes, its type in handles', () => {
    const payment = machineEvents.find((event) => event.action?.type === 'PAYMENT_SUCCEEDED');
    expect(payment?.action?.amountPaid).toBe(4000);
    expect(payment?.changes).toBeUndefined();
    expect(stateOf(capture.runs.both).Checkout).toEqual({
      value: 'pending',
      status: 'active',
      handles: ['PAYMENT_SUCCEEDED', 'PAYMENT_FAILED'],
      context: { items: ['fuel-cell'], total: 40 },
    });
  });

  it('reads the misspelled payment with no changes, its type not in handles', () => {
    const misspelled = machineEvents.find((event) => event.action?.type === 'PAYMENT_SUCCESS');
    expect(misspelled?.changes).toBeUndefined();
    expect(stateOf(capture.runs.both).Checkout.handles).not.toContain('PAYMENT_SUCCESS');
  });

  it('reads the store refusing and the store misspelled alike', () => {
    const [refused, misspelled] = storeEvents.slice(-2);
    expect(refused.action?.type).toBe('paymentSucceeded');
    expect(misspelled.action?.type).toBe('paymentSucceded');
    expect(refused.changes).toBeUndefined();
    expect(misspelled.changes).toBeUndefined();
    expect(stateOf(capture.runs.both)['Checkout store']).toMatchObject({
      status: 'active',
      context: { orderStatus: 'pending' },
    });
  });

  it('reads the fixed machine confirming, and done', () => {
    const payment = eventsOf(capture.runs.fixed).find(
      (event) => event.action?.type === 'PAYMENT_SUCCEEDED',
    );
    expect(payment?.changes).toEqual(
      expect.arrayContaining([
        { path: 'Checkout.value', before: 'pending', after: 'confirmed' },
        { path: 'Checkout.status', before: 'active', after: 'done' },
      ]),
    );
  });

  it('fails the tests on the bug and passes them on the fix', () => {
    const section = (heading: string) => {
      const lines = capture.runs.tests.screen;
      const start = lines.indexOf(`== ${heading}`);
      const end = lines.findIndex((line, index) => index > start && line.startsWith('== '));
      return lines.slice(start, end === -1 ? undefined : end);
    };
    expect(section('machine, original')).toEqual(
      expect.arrayContaining(['ℹ pass 1', 'ℹ fail 1', "    actual: 'pending',"]),
    );
    expect(section('machine, fixed')).toEqual(expect.arrayContaining(['ℹ pass 2', 'ℹ fail 0']));
    expect(section('store, original')).toContain('ℹ fail 1');
    expect(section('store, fixed')).toContain('ℹ fail 0');
  });
});

describe('the machines of the article', () => {
  async function afterPayment(file: string, amountPaid: number): Promise<unknown> {
    const { checkoutMachine } = (await import(file)) as { checkoutMachine: AnyStateMachine };
    let [snapshot] = initialTransition(checkoutMachine);
    [snapshot] = transition(checkoutMachine, snapshot, {
      type: 'ADD',
      item: 'fuel-cell',
      price: 40,
    });
    [snapshot] = transition(checkoutMachine, snapshot, { type: 'CHECKOUT' });
    [snapshot] = transition(checkoutMachine, snapshot, { type: 'PAYMENT_SUCCEEDED', amountPaid });
    return snapshot.value;
  }

  it('leaves a payment in cents pending on the original, and confirms it on the fix', async () => {
    expect(await afterPayment('./checkout-machine.ts', 4000)).toBe('pending');
    expect(await afterPayment('./checkout-machine-fixed.ts', 4000)).toBe('confirmed');
    expect(await afterPayment('./checkout-machine-fixed.ts', 2000)).toBe('pending');
  });
});
