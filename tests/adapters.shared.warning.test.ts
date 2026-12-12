import { describe, it, expect, vi, afterEach, beforeEach, type MockInstance } from 'vitest';
import type { StateReport } from '../src/adapters/reportedState';
import type { AdapterSource } from '../src/types';
import { captureRequests } from './helpers/mcpRequests';

/**
 * The warning a developer gets when a report takes a label another holds, while a session
 * is on: with none on, nobody is shown the label. A label is warned about once in a
 * program, and three labels at most: each test loads the modules anew, as a program of
 * its own.
 */

const connected: StateReport[] = [];
let warn: MockInstance<(...data: unknown[]) => void>;
let reportState: typeof import('../src/adapters/reportedState').reportState;
let rocketStateMcp: typeof import('../src/adapters').rocketStateMcp;

function connect(identify: string, source: AdapterSource = 'zustand'): StateReport {
  const stateReport = reportState(source, identify, () => 1);
  connected.push(stateReport);
  return stateReport;
}

beforeEach(async () => {
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.resetModules();
  ({ reportState } = await import('../src/adapters/reportedState'));
  ({ rocketStateMcp } = await import('../src/adapters'));
  captureRequests();
});

afterEach(() => {
  connected.splice(0).forEach((stateReport) => stateReport.stopReporting());
  rocketStateMcp.disable();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the warning of a label that changes hands', () => {
  it('says which label, that the one that changed last is shown, and what to do', () => {
    rocketStateMcp.enable();
    connect('Cart');
    connect('Cart');

    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(
      'Rocket State: two stores are reported as "Cart" (zustand, then zustand); the server ' +
        'shows the one that changed last. Give each its own label, or stop reporting the one ' +
        "not in use. (Under React's StrictMode, a store made in a useState initializer is " +
        'made twice.)',
    );
  });

  it('names both libraries when they differ', () => {
    rocketStateMcp.enable();
    connect('Shop', 'redux');
    connect('Shop', 'zustand');

    expect(warn.mock.calls[0][0]).toMatch(/as "Shop" \(redux, then zustand\)/);
  });

  it('is not given again when the label is taken back by a change', () => {
    rocketStateMcp.enable();
    const earlier = connect('Basket');
    connect('Basket');
    earlier.reportChange();

    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('is given once per label, however often the label is taken over', () => {
    rocketStateMcp.enable();
    connect('Wishlist');
    connect('Wishlist');
    connect('Wishlist');
    connect('Orders');
    connect('Orders');

    expect(warn).toHaveBeenCalledTimes(2);
  });

  it('names three labels in a program, then says once that more are not listed, then nothing', () => {
    rocketStateMcp.enable();
    for (const label of ['First', 'Second', 'Third', 'Fourth', 'Fifth']) {
      connect(label);
      connect(label, 'useState');
    }

    expect(warn).toHaveBeenCalledTimes(4);
    expect(warn.mock.calls.slice(0, 3).map(([text]) => text)).toEqual([
      expect.stringMatching(/as "First" \(zustand, then useState\)/),
      expect.stringMatching(/as "Second"/),
      expect.stringMatching(/as "Third"/),
    ]);
    expect(warn).toHaveBeenLastCalledWith(
      'Rocket State: "Fourth" is reported by two stores as well (zustand, then useState); ' +
        'further labels reported twice are no longer listed.',
    );
  });

  it('says nothing more once it has said that more labels are not listed', () => {
    rocketStateMcp.enable();
    for (const label of ['First', 'Second', 'Third', 'Fourth']) {
      connect(label);
      connect(label);
    }
    connect('First');
    connect('Fifth');
    connect('Fifth');

    expect(warn).toHaveBeenCalledTimes(4);
  });

  it('is not given when the earlier report was stopped first', () => {
    rocketStateMcp.enable();
    connect('Profile').stopReporting();
    connect('Profile');

    expect(warn).not.toHaveBeenCalled();
  });

  it('is not given in a production build', () => {
    rocketStateMcp.enable();
    vi.stubEnv('NODE_ENV', 'production');
    connect('Settings');
    connect('Settings');

    expect(warn).not.toHaveBeenCalled();
  });

  it('is not given, and nothing is thrown, where there is no `process`', () => {
    rocketStateMcp.enable();
    connect('Theme');
    vi.stubGlobal('process', undefined);
    let thrown: unknown;
    try {
      connect('Theme');
    } catch (error) {
      thrown = error;
    } finally {
      // (Put back at once: the test runner needs it)
      vi.unstubAllGlobals();
    }

    expect(thrown).toBeUndefined();
    expect(warn).not.toHaveBeenCalled();
  });
});

describe('the warning, while no session is on', () => {
  it('is not given: nobody is shown the label', () => {
    connect('Cart');
    connect('Cart');

    expect(warn).not.toHaveBeenCalled();
  });

  it('is not given for the store each test of a suite makes with a Zustand reporter', async () => {
    const { zustandReporter } = await import('../src/adapters/zustand');
    const { createMiddlewareStore } = await import('./adapters.zustandStores');
    for (const test of ['first test', 'second test', 'third test']) {
      createMiddlewareStore(zustandReporter({ identify: 'Cart' })(() => ({ madeBy: test })));
    }

    expect(warn).not.toHaveBeenCalled();
  });

  it('is given as a session starts, for a label two reports still share', () => {
    connect('Shop', 'redux');
    connect('Shop', 'zustand');
    rocketStateMcp.enable();

    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toMatch(
      /two stores are reported as "Shop" \(redux, then zustand\)/,
    );
  });

  it('is given once, not again by the sessions that start after', () => {
    connect('Cart');
    connect('Cart');
    rocketStateMcp.enable();
    rocketStateMcp.disable();
    rocketStateMcp.enable();

    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('is not given as a session starts when the report that held the label was stopped by then', () => {
    connect('Cart');
    connect('Cart').stopReporting();
    rocketStateMcp.enable();
    connect('Cart').reportChange();

    expect(warn).not.toHaveBeenCalled();
  });

  it('is not given as a session starts when the report that lost the label was stopped by then', () => {
    const earlier = connect('Cart');
    connect('Cart');
    earlier.stopReporting();
    rocketStateMcp.enable();

    expect(warn).not.toHaveBeenCalled();
  });

  it('keeps to three labels by name for the labels a session finds shared as it starts', () => {
    for (const label of ['First', 'Second', 'Third', 'Fourth', 'Fifth']) {
      connect(label);
      connect(label);
    }
    rocketStateMcp.enable();

    expect(warn).toHaveBeenCalledTimes(4);
    expect(warn).toHaveBeenLastCalledWith(
      expect.stringMatching(/"Fourth" is reported by two stores as well/),
    );
  });
});
