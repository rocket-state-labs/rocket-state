import { describe, it, expect, vi, afterEach, beforeEach, type MockInstance } from 'vitest';
import { reportState, type StateReport } from '../src/adapters/reportedState';
import type { AdapterSource } from '../src/types';

/**
 * The warning a developer gets when a report takes a label another holds. Each test uses labels
 * of its own: a label is warned about once in a program, and the tests share one.
 */

const connected: StateReport[] = [];
let warn: MockInstance<(...data: unknown[]) => void>;

function connect(identify: string, source: AdapterSource = 'zustand'): StateReport {
  const stateReport = reportState(source, identify, () => 1);
  connected.push(stateReport);
  return stateReport;
}

beforeEach(() => {
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  connected.splice(0).forEach((stateReport) => stateReport.stopReporting());
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('the warning of a label that changes hands', () => {
  it('says which label, that the one that changed last is shown, and what to do', () => {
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
    connect('Shop', 'redux');
    connect('Shop', 'zustand');

    expect(warn.mock.calls[0][0]).toMatch(/as "Shop" \(redux, then zustand\)/);
  });

  it('is not given again when the label is taken back by a change', () => {
    const earlier = connect('Basket');
    connect('Basket');
    earlier.reportChange();

    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('is given once per label, however often the label is taken over', () => {
    connect('Wishlist');
    connect('Wishlist');
    connect('Wishlist');
    connect('Orders');
    connect('Orders');

    expect(warn).toHaveBeenCalledTimes(2);
  });

  it('is not given when the earlier report was stopped first', () => {
    connect('Profile').stopReporting();
    connect('Profile');

    expect(warn).not.toHaveBeenCalled();
  });

  it('is not given in a production build', () => {
    vi.stubEnv('NODE_ENV', 'production');
    connect('Settings');
    connect('Settings');

    expect(warn).not.toHaveBeenCalled();
  });

  it('is not given, and nothing is thrown, where there is no `process`', () => {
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
