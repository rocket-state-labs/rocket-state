import { describe, it, expect, afterEach, vi } from 'vitest';
import { reportErrors, rocketStateMcp } from '../src/adapters';
import { rocketStateReduxDevTools } from '../src/devtools';
import { captureRequests, sentEvents, untilSent } from './helpers/mcpRequests';

/**
 * `reportErrors()` in Node, where it observes `uncaughtExceptionMonitor`, and in React
 * Native, where it takes `ErrorUtils`' global handler (a stand-in here). The tests emit
 * the monitor's event themselves: Node calls its listeners the same way just before it
 * ends the process for an uncaught error, which a test runner cannot do.
 */

const stops: Array<() => void> = [];

afterEach(() => {
  stops.splice(0).forEach((stop) => stop());
  rocketStateMcp.disable();
  rocketStateReduxDevTools.disable();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

function startReporting(options?: Parameters<typeof reportErrors>[0]) {
  const stop = reportErrors(options);
  stops.push(stop);
  return stop;
}

/** What Node does for an error nothing caught, before it ends the process. */
function emitUncaught(error: unknown, origin = 'uncaughtException') {
  process.emit('uncaughtExceptionMonitor', error as Error, origin as 'uncaughtException');
}

describe('reportErrors in Node', () => {
  it('reports an uncaught error as error/uncaught, with its name and message', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    startReporting();
    emitUncaught(new RangeError('Too far'));
    await untilSent();

    expect(sentEvents(requests)).toEqual([
      {
        at: expect.any(Number),
        source: 'error',
        identify: 'uncaught',
        action: { message: 'Too far', name: 'RangeError' },
        error: 'RangeError: Too far',
      },
    ]);
  });

  it('reports a rejection Node raises as an uncaught error as error/unhandled rejection', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    startReporting();
    emitUncaught(new Error('Not found'), 'unhandledRejection');
    await untilSent();

    expect(sentEvents(requests)).toMatchObject([
      { identify: 'unhandled rejection', error: 'Error: Not found' },
    ]);
  });

  it('reports what is no error by its text', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    startReporting();
    emitUncaught('boom');
    emitUncaught(undefined);
    await untilSent();

    expect(sentEvents(requests).map(({ action, error }) => ({ action, error }))).toEqual([
      { action: { message: 'boom' }, error: 'boom' },
      { action: { message: 'undefined' }, error: 'undefined' },
    ]);
  });

  it('reports an error that cannot be read, and throws nothing', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    startReporting();
    const unreadable = Object.defineProperty({}, 'message', {
      get() {
        throw new Error('No reading this');
      },
    });
    emitUncaught(unreadable);
    await untilSent();

    expect(sentEvents(requests)[0].error).toBe('An error that could not be read');
  });

  it('cuts a long message to 500 characters', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    startReporting();
    emitUncaught(new Error('x'.repeat(2000)));
    await untilSent();

    expect(sentEvents(requests)[0].error).toBe(`Error: ${'x'.repeat(500)}`);
  });

  it('reads nothing of an error while no session is on, and sends nothing', () => {
    const requests = captureRequests();
    startReporting();
    const readMessage = vi.fn(() => 'Nobody listens');
    emitUncaught(Object.defineProperty({}, 'message', { get: readMessage }));

    expect(readMessage).not.toHaveBeenCalled();
    expect(requests).toEqual([]);
  });

  it('reports to the session the DevTools bridge started, in an app that has pods', async () => {
    const requests = captureRequests();
    rocketStateReduxDevTools.enable({ mcp: {} });
    startReporting();
    emitUncaught(new Error('In an app with pods'));
    await untilSent();

    expect(sentEvents(requests)).toMatchObject([{ source: 'error', identify: 'uncaught' }]);
  });

  it('adds no listener that handles an error: the process ends as it would without it', () => {
    const handlersBefore = [
      process.listenerCount('uncaughtException'),
      process.listenerCount('unhandledRejection'),
    ];
    startReporting();

    expect([
      process.listenerCount('uncaughtException'),
      process.listenerCount('unhandledRejection'),
    ]).toEqual(handlersBefore);
  });

  it('removes its listener when the function it returned is called', () => {
    const monitorsBefore = process.listenerCount('uncaughtExceptionMonitor');
    const stop = startReporting();
    expect(process.listenerCount('uncaughtExceptionMonitor')).toBe(monitorsBefore + 1);

    stop();
    stop();
    expect(process.listenerCount('uncaughtExceptionMonitor')).toBe(monitorsBefore);
  });

  it('leaves out the kind its options turn off', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    startReporting({ uncaught: false });
    startReporting({ unhandledRejections: false });
    emitUncaught(new Error('Thrown'));
    emitUncaught(new Error('Rejected'), 'unhandledRejection');
    await untilSent();

    // (Each once: by the one of the two that reports its kind)
    expect(sentEvents(requests).map((event) => event.identify)).toEqual([
      'uncaught',
      'unhandled rejection',
    ]);
  });

  it('reports an error when `only` names the stores to report: an error is no store', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable({ only: ['Cart'] });
    startReporting();
    emitUncaught(new Error('Thrown'));
    await untilSent();

    expect(sentEvents(requests)).toMatchObject([{ source: 'error', identify: 'uncaught' }]);
  });

  it('leaves out the kind of error `except` names', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable({ except: ['unhandled rejection'] });
    startReporting();
    emitUncaught(new Error('Rejected'), 'unhandledRejection');
    emitUncaught(new Error('Thrown'));
    await untilSent();

    expect(sentEvents(requests).map((event) => event.identify)).toEqual(['uncaught']);
  });

  it('listens to nothing where there is neither a global with events nor a process', () => {
    vi.stubGlobal('process', { env: process.env });
    let stop: () => void;
    try {
      stop = reportErrors();
    } finally {
      vi.unstubAllGlobals();
    }

    expect(stop).not.toThrow();
  });
});

/** A stand-in for React Native's `ErrorUtils`, with the handler React Native installs. */
function installErrorUtils() {
  const nativeHandler = vi.fn();
  let globalHandler: ((error: unknown, isFatal?: boolean) => void) | undefined = nativeHandler;
  const errorUtils = {
    getGlobalHandler: () => globalHandler,
    setGlobalHandler(handler: typeof globalHandler) {
      globalHandler = handler;
    },
  };
  vi.stubGlobal('ErrorUtils', errorUtils);
  return { errorUtils, nativeHandler };
}

describe('reportErrors in React Native', () => {
  it("reports an uncaught error, then hands it on to React Native's handler as it was given", async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { errorUtils, nativeHandler } = installErrorUtils();
    startReporting();
    const error = new TypeError('undefined is not a function');
    errorUtils.getGlobalHandler()?.(error, true);
    await untilSent();

    expect(nativeHandler).toHaveBeenCalledWith(error, true);
    expect(sentEvents(requests)).toMatchObject([
      { identify: 'uncaught', error: 'TypeError: undefined is not a function' },
    ]);
  });

  it('listens to no process when React Native is there: each error is reported once', () => {
    installErrorUtils();
    const monitorsBefore = process.listenerCount('uncaughtExceptionMonitor');
    startReporting();

    expect(process.listenerCount('uncaughtExceptionMonitor')).toBe(monitorsBefore);
  });

  it('works where no handler was installed before it', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { errorUtils } = installErrorUtils();
    errorUtils.setGlobalHandler(undefined);
    const stop = startReporting();
    errorUtils.getGlobalHandler()?.(new Error('Alone'));
    stop();
    await untilSent();

    expect(sentEvents(requests)).toHaveLength(1);
    expect(errorUtils.getGlobalHandler()).toBeUndefined();
  });

  it('puts the handler that was there back when it stops', () => {
    const { errorUtils, nativeHandler } = installErrorUtils();
    const stop = startReporting();
    stop();

    expect(errorUtils.getGlobalHandler()).toBe(nativeHandler);
  });

  it('leaves a handler set after it in place when it stops', () => {
    const { errorUtils } = installErrorUtils();
    const stop = startReporting();
    const laterHandler = vi.fn();
    errorUtils.setGlobalHandler(laterHandler);
    stop();

    expect(errorUtils.getGlobalHandler()).toBe(laterHandler);
  });

  it('takes no handler when uncaught errors are not to be reported', () => {
    const { errorUtils, nativeHandler } = installErrorUtils();
    const stop = startReporting({ uncaught: false });

    expect(errorUtils.getGlobalHandler()).toBe(nativeHandler);
    expect(stop).not.toThrow();
  });
});
