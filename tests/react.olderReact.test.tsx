import React from 'react';
import { renderToString } from 'react-dom/server';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { launchPods, pod, restorePods } from '../src';
import { Satellite, usePodValue, useSyncedPod } from '../src/react';
import type { ReadonlyPod } from '../src/types';
import {
  act,
  cleanup,
  countSubscribers,
  ErrorBoundary,
  render,
  silenceErrorReports,
} from './helpers/reactHarness';

/**
 * React 16.8 and 17 have no `useSyncExternalStore`, so on them the bindings run
 * their own version of it (`src/react/syncExternalStore.ts`). The React version
 * matrix runs the whole suite on those versions. This file runs the same code on
 * whatever React is installed, by hiding the built-in hook, so that a change to the
 * fallback is caught by a plain `pnpm test` as well.
 */
vi.mock('react', async (importOriginal) => {
  const actual = await importOriginal<
    typeof import('react') & { default?: typeof import('react') }
  >();
  // React 16 and 17 are CommonJS without named exports: everything is on `default`
  const react = { ...actual.default, ...actual, useSyncExternalStore: undefined };
  return { ...react, default: react };
});

describe('the bindings on a React without useSyncExternalStore', () => {
  afterEach(() => {
    cleanup();
    restorePods();
    vi.unstubAllGlobals();
  });

  it('re-renders a component when the pod it reads changes', () => {
    const count$ = pod(1);
    function Counter() {
      return <b>{usePodValue(count$)}</b>;
    }
    const { container } = render(<Counter />);

    act(() => count$.set(2));

    expect(container.textContent).toBe('2');
  });

  it('re-renders a <Satellite> when the pod it reads changes', () => {
    const name$ = pod('Ada');
    const { container } = render(
      <p>
        <Satellite>{name$}</Satellite>
      </p>,
    );

    act(() => name$.set('Grace'));

    expect(container.textContent).toBe('Grace');
  });

  it('keeps a <Satellite> following the pod it reads instead of one it stopped reading in the launch that changed it', () => {
    const showsDraft$ = pod(true);
    const draft$ = pod('draft 1');
    const saved$ = pod('saved 1');
    const { container } = render(
      <p>
        <Satellite>{() => (showsDraft$.get() ? draft$.get() : saved$.get())}</Satellite>
      </p>,
    );

    act(() => {
      launchPods(() => {
        draft$.set('draft 2');
        showsDraft$.set(false);
      });
    });
    act(() => saved$.set('saved 2'));

    expect(container.textContent).toBe('saved 2');
  });

  it('catches a change made between a render and its commit', () => {
    const shared: { decision$?: ReadonlyPod<boolean> } = {};
    function EarlierSibling() {
      'use no memo';
      return <i>{String(usePodValue(() => shared.decision$?.get()))}</i>;
    }
    function Owner({ decision }: { decision: boolean }) {
      shared.decision$ = useSyncedPod(decision);
      return null;
    }
    function App({ decision }: { decision: boolean }) {
      'use no memo';
      return (
        <p>
          <EarlierSibling />
          <Owner decision={decision} />
        </p>
      );
    }
    const { container, rerender } = render(<App decision={false} />);
    rerender(<App decision={false} />);
    expect(container.textContent).toBe('false');

    rerender(<App decision={true} />);

    expect(container.textContent).toBe('true');
  });

  it('catches a change a later sibling makes while it renders', () => {
    const count$ = pod(1);
    function Reader() {
      return <b>{usePodValue(count$)}</b>;
    }
    function LateWriter() {
      // Not something to do in an app; it is the simplest way to change a pod after
      // an earlier sibling has rendered and before that sibling is committed
      if (count$.peek() === 1) {
        count$.set(2);
      }
      return null;
    }

    const { container } = render(
      <p>
        <Reader />
        <LateWriter />
      </p>,
    );

    expect(container.textContent).toBe('2');
  });

  it('catches a change made before the component subscribed', () => {
    const count$ = pod(1);
    function Counter() {
      const count = usePodValue(count$);
      // A layout effect of the same commit runs before the subscription is made
      React.useLayoutEffect(() => {
        if (count === 1) {
          count$.set(5);
        }
      }, [count]);
      return <b>{count}</b>;
    }

    const { container } = render(<Counter />);

    expect(container.textContent).toBe('5');
  });

  it('catches a change made to a <Satellite> between its commit and its subscription', () => {
    const name$ = pod('Ada');
    function LayoutWriter() {
      // Layout effects run after the commit and before any subscription is made
      React.useLayoutEffect(() => {
        name$.set('Grace');
      }, []);
      return null;
    }

    const { container } = render(
      <p>
        <Satellite>{name$}</Satellite>
        <LayoutWriter />
      </p>,
    );

    expect(container.textContent).toBe('Grace');
  });

  it('lets a selector that starts to throw fail inside the render', () => {
    const shouldFail$ = pod(false);
    function Risky() {
      const value = usePodValue(() => {
        if (shouldFail$.get()) {
          throw new Error('selector failed');
        }
        return 'fine';
      });
      return <b>{value}</b>;
    }
    const { container } = render(
      <ErrorBoundary>
        <Risky />
      </ErrorBoundary>,
    );
    expect(container.textContent).toBe('fine');

    silenceErrorReports(() => {
      act(() => shouldFail$.set(true));
    });

    expect(container.textContent).toBe('Caught: selector failed');
  });

  it('lets a selector fail inside the render when a later sibling made it throw', () => {
    const shouldFail$ = pod(false);
    function Risky() {
      const value = usePodValue(() => {
        if (shouldFail$.get()) {
          throw new Error('selector failed');
        }
        return 'fine';
      });
      return <b>{value}</b>;
    }
    function LateWriter() {
      if (!shouldFail$.peek()) {
        shouldFail$.set(true);
      }
      return null;
    }

    let container: HTMLElement | undefined;
    silenceErrorReports(() => {
      container = render(
        <ErrorBoundary>
          <Risky />
          <LateWriter />
        </ErrorBoundary>,
      ).container;
    });

    expect(container?.textContent).toBe('Caught: selector failed');
  });

  it('leaves no subscription behind after unmount', () => {
    const count$ = pod(1);
    function Counter() {
      return <b>{usePodValue(count$)}</b>;
    }
    const { unmount } = render(<Counter />);
    expect(countSubscribers(count$)).toBe(1);

    unmount();

    expect(countSubscribers(count$)).toBe(0);
  });

  it('renders the current value on a server', () => {
    const count$ = pod(7);
    function Counter() {
      return <b>{usePodValue(count$)}</b>;
    }
    vi.stubGlobal('window', undefined);

    const html = renderToString(<Counter />);

    expect(html).toContain('7');
  });
});
