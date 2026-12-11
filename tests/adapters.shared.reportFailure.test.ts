import { describe, it, expect, vi, afterEach } from 'vitest';
import { rocketStateMcp } from '../src/adapters';
import { reportState, type StateReport } from '../src/adapters/reportedState';
import { captureRequests, sentEvents, untilSent } from './helpers/mcpRequests';

/**
 * `reportFailure()`, which every adapter has: something a store was asked to do threw.
 * And `sameObject`, which an adapter whose library replaces its state hands to
 * `reportChange()`.
 */

const connected: StateReport[] = [];

function connect(identify: string, value: unknown = { items: 0 }): StateReport {
  const stateReport = reportState('zustand', identify, () => value);
  connected.push(stateReport);
  return stateReport;
}

afterEach(() => {
  connected.splice(0).forEach((stateReport) => stateReport.stopReporting());
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('reportFailure', () => {
  it('sends an event of the label with the error and the action, and no value', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    connect('Cart').reportFailure(new TypeError('items is undefined'), { type: 'add' });
    await untilSent();

    expect(sentEvents(requests)[1]).toEqual({
      at: expect.any(Number),
      source: 'zustand',
      identify: 'Cart',
      action: { type: 'add' },
      error: 'TypeError: items is undefined',
    });
  });

  it('writes an error that is no Error by its text, and one with a message by its message alone', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const cart = connect('Cart');
    cart.reportFailure('Out of stock');
    cart.reportFailure({ message: 'Rejected by the server', status: 409 });
    await untilSent();

    expect(sentEvents(requests).map((event) => event.error)).toEqual([
      undefined,
      'Out of stock',
      'Rejected by the server',
    ]);
  });

  it('does not take the label from the report that holds it', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const requests = captureRequests();
    const first = connect('Cart', { items: 1 });
    connect('Cart', { items: 2 });
    first.reportFailure(new Error('Failed'));
    rocketStateMcp.enable();
    await untilSent();

    expect(requests[0].batch.state).toEqual({ Cart: { items: 2 } });
  });

  it('sends nothing while no session is on, nor once the report is stopped', async () => {
    const requests = captureRequests();
    const cart = connect('Cart');
    cart.reportFailure(new Error('Nobody listens'));
    rocketStateMcp.enable();
    cart.stopReporting();
    cart.reportFailure(new Error('Stopped'));
    await untilSent();

    expect(sentEvents(requests).map((event) => event.error)).toEqual([undefined, undefined]);
  });
});

describe('reportChange with sameObject', () => {
  it('sends sameObject with the report', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    connect('Cart').reportChange({ type: 'add' }, undefined, true);
    await untilSent();

    expect(sentEvents(requests)[1]).toMatchObject({ action: { type: 'add' }, sameObject: true });
  });

  it('sends no sameObject when it is not given', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    connect('Cart').reportChange({ type: 'add' });
    await untilSent();

    expect(sentEvents(requests)[1]).not.toHaveProperty('sameObject');
  });
});
