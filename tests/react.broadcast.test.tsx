import React, { StrictMode, Suspense, useEffect, useState } from 'react';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { origin, pod, restorePods } from '../src';
import { broadcast, rocketStateReduxDevTools } from '../src/devtools';
import { usePodValue, useSatellite } from '../src/react';
import { act, cleanup, render } from './helpers/reactHarness';

/**
 * `broadcast()` called from React: in an event handler, an effect, a satellite of a
 * component, and in render. This file runs in the normal suite and again under
 * `pnpm test:compiler`, where its components are compiled first: a broadcast in a
 * compiled component's handler or effect must still be sent every time.
 */
const isCompilerOn = process.env.ROCKET_REACT_COMPILER !== undefined;

/** A compiled component keeps its cached values in an array it indexes as `$[0]`, `$[1]`, ... */
function isCompiled(component: (props: never) => unknown): boolean {
  return /\$\[\d+\]/.test(component.toString());
}

const startTransition = (React as { startTransition?: (work: () => void) => void }).startTransition;

/** Thrown by a component that is not ready: React keeps what is on screen and waits. */
const NEVER_READY = new Promise<never>(() => {});

/** The type of every action the extension is sent, in order. */
function recordActions(): string[] {
  const types: string[] = [];
  vi.stubGlobal('__REDUX_DEVTOOLS_EXTENSION__', {
    connect: () => ({
      init: () => {},
      send: (action: { type: string }) => types.push(action.type),
    }),
  });
  rocketStateReduxDevTools.enable();
  return types;
}

function CheckoutButton({ cartId }: { cartId: string }) {
  return (
    <button
      type="button"
      onClick={() => broadcast('checkout started', { cartId }, origin('CheckoutButton'))}
    >
      Check out
    </button>
  );
}

function PageView({ page }: { page: string }) {
  useEffect(() => {
    broadcast('page shown', { page });
  }, [page]);
  return <p>{page}</p>;
}

const count$ = pod(0);

function CountWatcher() {
  useSatellite(
    () => {
      broadcast('count seen', count$.get());
    },
    { identify: 'Count watcher' },
  );
  return null;
}

function RenderedCount() {
  const count = usePodValue(count$);
  broadcast('rendered', count);
  return <p>{count}</p>;
}

describe('broadcast() called from React', () => {
  afterEach(() => {
    cleanup();
    rocketStateReduxDevTools.disable();
    vi.unstubAllGlobals();
    restorePods();
  });

  it.runIf(isCompilerOn)(
    'is called from components that really are compiled in the compiler run',
    () => {
      const notCompiled = [CheckoutButton, PageView, CountWatcher, RenderedCount].filter(
        (component) => !isCompiled(component as never),
      );

      expect(notCompiled.map((component) => component.name)).toEqual([]);
    },
  );

  it('is sent once for every click on a button whose handler calls it', () => {
    const types = recordActions();
    const { container } = render(<CheckoutButton cartId="c1" />);

    for (let click = 0; click < 3; click += 1) {
      act(() => container.querySelector('button')?.click());
    }

    expect(types).toEqual(Array(3).fill('broadcast/checkout started [origin] CheckoutButton'));
  });

  it('is sent every time an effect that calls it runs', () => {
    const types = recordActions();
    const { rerender } = render(<PageView page="cart" />);

    rerender(<PageView page="cart" />);
    rerender(<PageView page="checkout" />);

    expect(types).toEqual(['broadcast/page shown', 'broadcast/page shown']);
  });

  it('is named after the labelled useSatellite() whose effect calls it', () => {
    const types = recordActions();
    render(<CountWatcher />);

    act(() => count$.set(1));

    expect(types.filter((type) => type.startsWith('broadcast'))).toEqual([
      'broadcast/count seen [origin] useSatellite/Count watcher',
      'broadcast/count seen [origin] useSatellite/Count watcher',
    ]);
  });

  it('is sent once for every render of a component that calls it in render', () => {
    const types = recordActions();
    render(<RenderedCount />);

    act(() => count$.set(1));

    expect(types).toEqual(['broadcast/rendered', 'broadcast/rendered']);
  });

  it('is sent twice for every render under <StrictMode>, which renders twice in development', () => {
    const types = recordActions();
    render(
      <StrictMode>
        <RenderedCount />
      </StrictMode>,
    );

    act(() => count$.set(1));

    expect(types).toHaveLength(4);
  });

  it.runIf(startTransition !== undefined)(
    'is sent for a render React never commits, the screen left as it was',
    () => {
      const types = recordActions();
      let showPending: () => void = () => {};
      function Pending(): React.ReactElement {
        broadcast('pending rendered');
        throw NEVER_READY;
      }
      function App() {
        const [isPending, setPending] = useState(false);
        showPending = () => setPending(true);
        return (
          <Suspense fallback={<p>loading</p>}>{isPending ? <Pending /> : <p>live</p>}</Suspense>
        );
      }
      const { container } = render(<App />);

      act(() => startTransition?.(showPending));

      expect(container.textContent).toBe('live');
      expect(types.length).toBeGreaterThan(0);
      expect(new Set(types)).toEqual(new Set(['broadcast/pending rendered']));
    },
  );

  it('sends nothing, and breaks nothing, from a component rendered before the bridge is on', () => {
    const { container } = render(<CheckoutButton cartId="c1" />);

    act(() => container.querySelector('button')?.click());
    const types = recordActions();

    expect(types).toEqual([]);
    expect(container.textContent).toBe('Check out');
  });
});
