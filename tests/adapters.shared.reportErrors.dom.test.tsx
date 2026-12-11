import { describe, it, expect, afterEach, vi } from 'vitest';
import { reportErrors, rocketStateMcp } from '../src/adapters';
import { captureRequests, sentEvents, untilSent } from './helpers/mcpRequests';

/**
 * `reportErrors()` on a page, where it listens to the global `error` and
 * `unhandledrejection` events (jsdom fires the first for what a listener threw; both
 * are dispatched here as a browser dispatches them).
 */

const stops: Array<() => void> = [];

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
  vi.unstubAllGlobals();
});

function startReporting(options?: Parameters<typeof reportErrors>[0]) {
  const stop = reportErrors(options);
  stops.push(stop);
  return stop;
}

/** The `error` event a browser fires for what nothing caught. */
function uncaughtErrorEvent(error: Error | null, message = error?.message ?? '') {
  return new ErrorEvent('error', {
    error,
    message,
    filename: 'http://localhost:5173/src/cart.ts',
    lineno: 12,
    colno: 7,
    cancelable: true,
  });
}

/** The `unhandledrejection` event a browser fires (jsdom has no `PromiseRejectionEvent`). */
function rejectionEvent(reason: unknown) {
  return Object.assign(new Event('unhandledrejection', { cancelable: true }), { reason });
}

describe('reportErrors on a page', () => {
  it('reports an uncaught error with its name, its message, and where it was thrown', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    startReporting();
    window.dispatchEvent(uncaughtErrorEvent(new TypeError('items is undefined')));
    await untilSent();

    expect(sentEvents(requests)).toEqual([
      {
        at: expect.any(Number),
        source: 'error',
        identify: 'uncaught',
        action: {
          message: 'items is undefined',
          name: 'TypeError',
          source: 'http://localhost:5173/src/cart.ts:12',
        },
        error: 'TypeError: items is undefined',
      },
    ]);
  });

  it('reports the message alone of a script of another origin, which hands over no error', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    startReporting();
    window.dispatchEvent(uncaughtErrorEvent(null, 'Script error.'));
    await untilSent();

    expect(sentEvents(requests)[0].error).toBe('Script error.');
  });

  it('leaves out where it was thrown when the event does not say', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    startReporting();
    window.dispatchEvent(new ErrorEvent('error', { error: new Error('Somewhere') }));
    await untilSent();

    expect(sentEvents(requests)[0].action).toEqual({ message: 'Somewhere', name: 'Error' });
  });

  it('reports a promise rejected with no handler as error/unhandled rejection', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    startReporting();
    window.dispatchEvent(rejectionEvent(new Error('Request failed with status code 500')));
    await untilSent();

    expect(sentEvents(requests)).toMatchObject([
      {
        identify: 'unhandled rejection',
        action: { message: 'Request failed with status code 500', name: 'Error' },
        error: 'Error: Request failed with status code 500',
      },
    ]);
  });

  it('never prevents what the browser does with the error', () => {
    captureRequests();
    rocketStateMcp.enable();
    startReporting();
    const errorEvent = uncaughtErrorEvent(new Error('Shown in the console'));
    const rejection = rejectionEvent('Shown too');
    window.dispatchEvent(errorEvent);
    window.dispatchEvent(rejection);

    expect([errorEvent.defaultPrevented, rejection.defaultPrevented]).toEqual([false, false]);
  });

  it('removes both listeners when the function it returned is called', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const stop = startReporting();
    stop();
    // (A listener of the test's own: with none, the test runner takes the event for an
    // error of the test)
    const listenerOfTheTest = () => {};
    window.addEventListener('error', listenerOfTheTest);
    window.dispatchEvent(uncaughtErrorEvent(new Error('Not heard')));
    window.dispatchEvent(rejectionEvent('Not heard either'));
    window.removeEventListener('error', listenerOfTheTest);
    await untilSent();

    expect(sentEvents(requests)).toEqual([]);
  });

  it('adds only the listeners its options ask for', () => {
    const addEventListener = vi.spyOn(window, 'addEventListener');
    startReporting({ uncaught: false });
    startReporting({ unhandledRejections: false });

    expect(addEventListener.mock.calls.map(([type]) => type)).toEqual([
      'unhandledrejection',
      'error',
    ]);
  });
});
