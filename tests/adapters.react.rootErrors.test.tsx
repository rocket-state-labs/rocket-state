import React, { type ReactElement } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { rocketStateMcp } from '../src/adapters';
import { reportRootErrors, type RootErrorHandlers } from '../src/adapters/react';
import { captureRequests, sentEvents, untilSent } from './helpers/mcpRequests';
import { ErrorBoundary } from './helpers/reactHarness';

/**
 * `reportRootErrors()`: the error callbacks of a root of React DOM, which report what React
 * catches or recovers from and otherwise do what React does without them. The roots here are
 * real ones, rendered outside `act()`: inside it, React throws an uncaught error out of
 * `act()` instead of handing it to the root.
 */

/** React's version, which a test may stand in for (`reportError`'s fallback differs on 18). */
const reactVersion = vi.hoisted(() => ({ replacement: undefined as string | undefined }));

vi.mock('react', async (importOriginal) => {
  const namespace = await importOriginal<{ default: typeof import('react') }>();
  // (React's exports, read from `default`: those of React 16 and 17 are not found by name)
  const actual = namespace.default as typeof import('react') & Record<string, unknown>;
  return {
    ...namespace,
    ...actual,
    // (Named in brackets: the suite of shortened names shortens `version` where it is a property)
    get ['version']() {
      return reactVersion.replacement ?? actual['version'];
    },
  };
});

interface Root {
  render(element: ReactElement): void;
  unmount(): void;
}
interface ClientModule {
  createRoot(container: Element, options?: RootErrorHandlers): Root;
  hydrateRoot(container: Element, element: ReactElement, options?: RootErrorHandlers): Root;
}

/** `react-dom/client`, which React 16 and 17 do not have. */
async function loadClient(): Promise<ClientModule | undefined> {
  const specifier = 'react-dom/client';
  try {
    const client = (await import(/* @vite-ignore */ specifier)) as ClientModule & {
      default?: ClientModule;
    };
    return { ...client.default, ...client };
  } catch {
    return undefined;
  }
}

const client = await loadClient();
// (Named in brackets: the suite of shortened names shortens `version` where it is a property)
const [reactMajor, reactMinor] = React['version'].split('.').map(Number);
/** React 18.2 and later hand the component stack to `onRecoverableError`; 18.0 and 18.1 none. */
const handsOverComponentStack = reactMajor > 18 || reactMinor >= 2;
/** React 19 and later: caught and uncaught errors are handed to the root. */
const itOnReact19 = it.skipIf(reactMajor < 19);
/** React 18 and later: a hydration mismatch is handed to the root. */
const itOnReact18 = it.skipIf(client === undefined);

const mountedRoots: Root[] = [];

/**
 * Lets React render, commit and hand its errors over, outside `act()`. React works in tasks
 * of its scheduler (`setImmediate` in Node), so this waits whole turns of the event loop, a
 * timer and then an immediate, and not an amount of time: on a busy machine a timer of
 * 10 ms alone was due before React's first task had run.
 */
async function untilRendered(): Promise<void> {
  for (let turn = 0; turn < 6; turn += 1) {
    await new Promise((resolve) => setTimeout(resolve, 2));
    await new Promise((resolve) => setImmediate(resolve));
  }
}

async function mount(element: ReactElement, options?: RootErrorHandlers): Promise<void> {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const root = (client as ClientModule).createRoot(container, options);
  mountedRoots.push(root);
  root.render(element);
  await untilRendered();
}

/** Renders `server` as a server would, then hydrates it with `browser`. */
async function hydrate(
  server: ReactElement,
  browser: ReactElement,
  options?: RootErrorHandlers,
): Promise<void> {
  const container = document.createElement('div');
  container.innerHTML = renderToString(server);
  document.body.appendChild(container);
  mountedRoots.push((client as ClientModule).hydrateRoot(container, browser, options));
  await untilRendered();
}

// (A new error each time: React keeps the component stack of an error it has seen, by the error)
const failure = () => new TypeError('user is undefined');

function Profile(): ReactElement {
  throw failure();
}

/** An error boundary's caught error: Profile throws inside the boundary. */
const caughtApp = (
  <main>
    <ErrorBoundary>
      <section>
        <Profile />
      </section>
    </ErrorBoundary>
  </main>
);
/** An uncaught error: no boundary around Profile. */
const uncaughtApp = (
  <main>
    <Profile />
  </main>
);

function Clock(props: { time: string }) {
  return <p>{props.time}</p>;
}

/** What React writes to the console, and every `error` event the page sees, in order. */
function recordConsole() {
  const records: unknown[][] = [];
  vi.spyOn(console, 'error').mockImplementation((...data) => records.push(['error', ...data]));
  vi.spyOn(console, 'warn').mockImplementation((...data) => records.push(['warn', ...data]));
  // (Cancelled, so that jsdom does not print each uncaught error: alike in every run)
  const onError = (event: ErrorEvent) => {
    records.push(['error event', event.error]);
    event.preventDefault();
  };
  window.addEventListener('error', onError);
  return {
    records,
    stop: () => {
      window.removeEventListener('error', onError);
      vi.restoreAllMocks();
    },
  };
}

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = false;

afterEach(async () => {
  for (const root of mountedRoots.splice(0)) {
    root.unmount();
  }
  document.body.innerHTML = '';
  await untilSent();
  rocketStateMcp.disable();
  reactVersion.replacement = undefined;
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('reportRootErrors with React’s roots', () => {
  itOnReact19(
    'reports an error an error boundary caught, with the components around it',
    async () => {
      vi.spyOn(console, 'error').mockImplementation(() => {});
      const requests = captureRequests();
      rocketStateMcp.enable();
      await mount(caughtApp, reportRootErrors());
      await untilSent();

      expect(sentEvents(requests)).toEqual([
        {
          at: expect.any(Number),
          source: 'error',
          identify: 'react caught',
          action: {
            message: 'user is undefined',
            name: 'TypeError',
            components: ['Profile', 'ErrorBoundary'],
          },
          error: 'TypeError: user is undefined',
        },
      ]);
    },
  );

  itOnReact19('reports an error nothing caught', async () => {
    const recorded = recordConsole();
    const requests = captureRequests();
    rocketStateMcp.enable();
    await mount(uncaughtApp, reportRootErrors());
    recorded.stop();
    await untilSent();

    expect(sentEvents(requests)).toEqual([
      expect.objectContaining({
        identify: 'react uncaught',
        action: { message: 'user is undefined', name: 'TypeError', components: ['Profile'] },
      }),
    ]);
  });

  itOnReact18('reports a hydration mismatch React recovered from', async () => {
    const recorded = recordConsole();
    const requests = captureRequests();
    rocketStateMcp.enable();
    await hydrate(<Clock time="server" />, <Clock time="browser" />, reportRootErrors());
    recorded.stop();
    await untilSent();

    const [mismatch, ...after] = sentEvents(requests);
    expect(mismatch).toEqual(
      expect.objectContaining({
        source: 'error',
        identify: 'react recoverable',
        action: expect.objectContaining({
          components: handsOverComponentStack ? ['Clock'] : [],
        }),
        error: expect.stringMatching(/hydrat|does not match/i),
      }),
    );
    // (React 18 hands over a second error, that the whole root is rendered again in the browser)
    expect(after.map((event) => event.identify)).toEqual(
      reactMajor < 19 ? ['react recoverable'] : [],
    );
  });

  itOnReact19('reports, then calls the app’s own handler instead of React’s default', async () => {
    const onCaughtError = vi.fn();
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const requests = captureRequests();
    rocketStateMcp.enable();
    await mount(caughtApp, reportRootErrors({ onCaughtError }));
    await untilSent();

    expect(onCaughtError).toHaveBeenCalledWith(
      failure(),
      expect.objectContaining({
        componentStack: expect.stringContaining('Profile'),
        errorBoundary: expect.any(ErrorBoundary),
      }),
    );
    expect(consoleError).not.toHaveBeenCalled();
    expect(sentEvents(requests).map((event) => event.identify)).toEqual(['react caught']);
  });

  itOnReact19(
    'reports nothing while no session is on, and React’s default still runs',
    async () => {
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
      const requests = captureRequests();
      await mount(caughtApp, reportRootErrors());
      rocketStateMcp.enable();
      await untilSent();

      expect(sentEvents(requests)).toEqual([]);
      expect(consoleError).toHaveBeenCalledTimes(1);
    },
  );
});

describe('the console of an app with reportRootErrors, against one without', () => {
  /** What the console and the page show when `element` is rendered with these root options. */
  async function shownBy(
    render: (options: RootErrorHandlers) => Promise<void>,
    isReported: boolean,
  ) {
    const recorded = recordConsole();
    try {
      await render(isReported ? reportRootErrors() : {});
    } finally {
      recorded.stop();
    }
    return recorded.records;
  }

  itOnReact19('is the same for an error an error boundary caught', async () => {
    const render = (options: RootErrorHandlers) => mount(caughtApp, options);
    const without = await shownBy(render, false);
    const withReport = await shownBy(render, true);

    expect(without).toEqual([
      [
        'error',
        '%o\n\n%s\n\n%s\n',
        failure(),
        'The above error occurred in the <Profile> component.',
        'React will try to recreate this component tree from scratch using the error boundary ' +
          'you provided, ErrorBoundary.',
      ],
    ]);
    expect(withReport).toEqual(without);
  });

  itOnReact19('is the same for an error nothing caught', async () => {
    const render = (options: RootErrorHandlers) => mount(uncaughtApp, options);
    const without = await shownBy(render, false);
    const withReport = await shownBy(render, true);

    expect(without).toEqual(
      expect.arrayContaining([
        ['error event', failure()],
        [
          'warn',
          '%s\n\n%s\n',
          'An error occurred in the <Profile> component.',
          expect.stringContaining('Consider adding an error boundary'),
        ],
      ]),
    );
    expect(withReport).toEqual(without);
  });

  itOnReact18('is the same for a hydration mismatch', async () => {
    const render = (options: RootErrorHandlers) =>
      hydrate(<Clock time="server" />, <Clock time="browser" />, options);
    const without = await shownBy(render, false);
    const withReport = await shownBy(render, true);

    expect(without.length).toBeGreaterThan(0);
    expect(withReport).toEqual(without);
  });
});

describe('React’s default for each kind, as the callbacks do it when the app gives none', () => {
  const caughtInfo = { componentStack: '\n    at Profile (src/Profile.tsx:3:9)\n    at main' };

  it('logs a caught error alone in a production build', () => {
    vi.stubEnv('NODE_ENV', 'production');
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const error = failure();
    reportRootErrors().onCaughtError(error, caughtInfo);

    expect(consoleError.mock.calls).toEqual([[error]]);
  });

  it('logs a caught error alone where there is no `process` to say which build it is', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { onCaughtError } = reportRootErrors();
    const error = failure();
    vi.stubGlobal('process', undefined);
    try {
      onCaughtError(error, caughtInfo);
    } finally {
      // (Put back at once: the test runner needs it)
      vi.unstubAllGlobals();
    }

    expect(consoleError.mock.calls).toEqual([[error]]);
  });

  it('names no component, and an anonymous boundary, when React hands over neither', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    reportRootErrors().onCaughtError(failure(), {});

    expect(consoleError.mock.calls[0].slice(2)).toEqual([
      'The above error occurred in one of your React components.',
      'React will try to recreate this component tree from scratch using the error boundary ' +
        'you provided, Anonymous.',
    ]);
  });

  it('names the boundary by its displayName first', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    class Guard extends React.Component {
      static displayName = 'CheckoutGuard';
    }
    reportRootErrors().onCaughtError(failure(), {
      ...caughtInfo,
      errorBoundary: new Guard({}),
    });

    expect(consoleError.mock.calls[0][3]).toMatch(/you provided, CheckoutGuard\.$/);
  });

  it('hands an uncaught error to `reportError` with no warning in a production build', () => {
    vi.stubEnv('NODE_ENV', 'production');
    const consoleWarn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const reportError = vi.fn();
    vi.stubGlobal('reportError', reportError);
    const error = failure();
    reportRootErrors().onUncaughtError(error, caughtInfo);

    expect(reportError).toHaveBeenCalledWith(error);
    expect(consoleWarn).not.toHaveBeenCalled();
  });

  it('warns that one of the components threw when the component stack names none', () => {
    vi.stubGlobal('reportError', vi.fn());
    const consoleWarn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    reportRootErrors().onUncaughtError(failure(), { componentStack: null });

    expect(consoleWarn.mock.calls[0][1]).toBe('An error occurred in one of your React components.');
  });

  it('dispatches an `error` event on the page, then logs it, where there is no `reportError` (React 19)', () => {
    reactVersion.replacement = '19.0.0';
    vi.stubGlobal('reportError', undefined);
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const events: ErrorEvent[] = [];
    const onError = (event: ErrorEvent) => events.push(event);
    window.addEventListener('error', onError);
    const error = failure();
    reportRootErrors().onRecoverableError(error, {});
    window.removeEventListener('error', onError);

    expect(
      events.map(({ message, error, cancelable }) => ({ message, error, cancelable })),
    ).toEqual([{ message: 'user is undefined', error, cancelable: true }]);
    expect(consoleError.mock.calls).toEqual([[error]]);
  });

  it('logs nothing when a listener cancelled that event, and gives a thrown string as the message', () => {
    reactVersion.replacement = '19.0.0';
    vi.stubGlobal('reportError', undefined);
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const messages: string[] = [];
    const onError = (event: ErrorEvent) => {
      messages.push(event.message);
      event.preventDefault();
    };
    window.addEventListener('error', onError);
    reportRootErrors().onRecoverableError('Text did not match', {});
    window.removeEventListener('error', onError);

    expect(messages).toEqual(['Text did not match']);
    expect(consoleError).not.toHaveBeenCalled();
  });

  it('emits `uncaughtException` on Node’s process where there is no page either (React 19)', () => {
    reactVersion.replacement = '19.0.0';
    vi.stubGlobal('reportError', undefined);
    vi.stubGlobal('window', undefined);
    // Node hands the test runner's own messages to the worker through `process.emit`: only
    // the uncaught error is kept from it, and for the one call (a mock that swallowed every
    // event until the test's end lost a message of the runner on a busy machine, which
    // then waited for ever)
    const emitted: unknown[][] = [];
    const emitAsNodeDoes = process.emit;
    process.emit = function emitButUncaught(this: unknown, ...event: unknown[]): boolean {
      if (event[0] !== 'uncaughtException') {
        return Reflect.apply(emitAsNodeDoes, this, event) as boolean;
      }
      emitted.push(event);
      return true;
    } as typeof process.emit;
    const error = failure();
    try {
      reportRootErrors().onRecoverableError(error, {});
    } finally {
      process.emit = emitAsNodeDoes;
      vi.unstubAllGlobals();
    }

    expect(emitted).toEqual([['uncaughtException', error]]);
  });

  it('logs the error where there is neither a page nor a `process` (React 19)', () => {
    reactVersion.replacement = '19.0.0';
    vi.stubGlobal('reportError', undefined);
    vi.stubGlobal('window', undefined);
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { onRecoverableError } = reportRootErrors();
    const error = failure();
    vi.stubGlobal('process', undefined);
    try {
      onRecoverableError(error, {});
    } finally {
      vi.unstubAllGlobals();
    }

    expect(consoleError.mock.calls).toEqual([[error]]);
  });

  it('logs a recoverable error where there is no `reportError` on React 18, which dispatches no event', () => {
    reactVersion.replacement = '18.3.1';
    vi.stubGlobal('reportError', undefined);
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const onError = vi.fn();
    window.addEventListener('error', onError);
    const error = failure();
    reportRootErrors().onRecoverableError(error, {});
    window.removeEventListener('error', onError);

    expect(onError).not.toHaveBeenCalled();
    expect(consoleError.mock.calls).toEqual([[error]]);
  });
});

describe('the report of a root’s error', () => {
  it('lists five components at most, React’s own elements left out', async () => {
    vi.stubGlobal('reportError', vi.fn());
    const requests = captureRequests();
    rocketStateMcp.enable();
    const componentStack = ['Leaf', 'div', 'Row', 'List', 'section', 'Panel', 'Page', 'App']
      .map(
        (name) =>
          `\n    at ${name} (${name === name.toLowerCase() ? '<anonymous>' : 'src/x.tsx:1:1'})`,
      )
      .join('');
    reportRootErrors({ onRecoverableError: () => {} }).onRecoverableError(failure(), {
      componentStack,
    });
    await untilSent();

    expect(sentEvents(requests)[0].action).toEqual({
      message: 'user is undefined',
      name: 'TypeError',
      components: ['Leaf', 'Row', 'List', 'Panel', 'Page'],
    });
  });

  it('lists no component when React hands over no details, as React 18.0 does', async () => {
    vi.stubGlobal('reportError', vi.fn());
    const requests = captureRequests();
    rocketStateMcp.enable();
    const { onRecoverableError } = reportRootErrors();
    (onRecoverableError as (error: unknown) => void)(failure());
    await untilSent();

    expect(sentEvents(requests)[0].action).toEqual(expect.objectContaining({ components: [] }));
  });

  it('never throws, and React’s default still runs, when the error’s details cannot be read', async () => {
    const requests = captureRequests();
    rocketStateMcp.enable();
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    const unreadable = {
      get componentStack(): string {
        throw new Error('Not today');
      },
    };
    expect(() => reportRootErrors().onCaughtError(failure(), unreadable)).not.toThrow();
    await untilSent();

    expect(consoleError).toHaveBeenCalledTimes(1);
    expect(sentEvents(requests)).toEqual([]);
  });
});
