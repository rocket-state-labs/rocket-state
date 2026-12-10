import React, { Suspense, useLayoutEffect } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { pod, persist, restorePods, type AsyncPod, type InstrumentationEvent } from '../src';
import { onCancel } from '../src/async';
import { setInstrumentationListener } from '../src/instrumentation';
import { Satellite, useAsyncPod, usePod, usePodValue } from '../src/react';
import { listenForDevToolsEvents } from './helpers/devtoolsEvents';
import {
  act,
  cleanup,
  countSubscribers,
  ErrorBoundary,
  render,
  silenceErrorReports,
} from './helpers/reactHarness';

/**
 * `hydrateRoot` and a `<Suspense>` boundary that is hydrated later exist from React 18
 * on. (`react-dom/client` is imported inside the test: React 16 and 17 have no such file.)
 */
const canHydrateInParts =
  typeof (React as { startTransition?: unknown }).startTransition === 'function';
type AsyncAct = (work: () => Promise<void>) => Promise<void>;

describe('React bindings: errors, hydration and components that are gone', () => {
  afterEach(() => {
    cleanup();
    restorePods();
    setInstrumentationListener(undefined);
    vi.restoreAllMocks();
    document.body.innerHTML = '';
  });

  describe('an equality function that throws', () => {
    it('is asked once for a change, and its error reaches the error boundary', () => {
      const source$ = pod('healthy');
      const isEqual = vi.fn((nextValue: string, previousValue: string) => {
        if (nextValue === 'bad') {
          throw new Error('comparator rejected this update');
        }
        return nextValue === previousValue;
      });
      function Widget() {
        return <span>{usePodValue(source$, isEqual)}</span>;
      }
      const { container } = render(
        <ErrorBoundary>
          <Widget />
        </ErrorBoundary>,
      );
      isEqual.mockClear();

      silenceErrorReports(() => {
        act(() => source$.set('bad'));
      });

      expect(container.textContent).toBe('Caught: comparator rejected this update');
      expect(isEqual).toHaveBeenCalledTimes(1);
      expect(source$.peek()).toBe('bad');
    });
  });

  describe('a computed pod that fails as React subscribes to it', () => {
    it('leaves the selector attached to nothing once its component is gone', () => {
      const first$ = pod(1);
      const isValid$ = pod(true);
      const second$ = pod(() => {
        if (!isValid$.get()) {
          throw new Error('second dependency failed');
        }
        return 2;
      });
      const selector = vi.fn(() => first$.get() + second$.get());
      function Tripwire(): null {
        // Runs between the render below and React's subscription to its store
        useLayoutEffect(() => {
          isValid$.set(false);
        }, []);
        return null;
      }
      function Total() {
        return <span>{usePodValue(selector)}</span>;
      }
      let result: ReturnType<typeof render> | undefined;
      silenceErrorReports(() => {
        result = render(
          <ErrorBoundary>
            <Total />
            <Tripwire />
          </ErrorBoundary>,
        );
      });
      expect(result?.container.textContent).toBe('Caught: second dependency failed');

      result?.unmount();
      selector.mockClear();
      first$.set(5);

      expect(selector).not.toHaveBeenCalled();
      expect(countSubscribers(first$)).toBe(0);
    });
  });

  describe('a computed list that cannot be worked out', () => {
    it('fails in the component that shows it, not at the write, and comes back', () => {
      const queue$ = pod<Array<{ id: string }> | 'invalid'>([{ id: 'a' }]);
      const tickets$ = pod(() => {
        const queue = queue$.get();
        if (queue === 'invalid') {
          throw new Error('Invalid queue response');
        }
        return queue;
      });
      function Queue() {
        return (
          <Satellite.Each pod={tickets$} keyExtractor={(ticket) => ticket.id}>
            {(ticket$) => <li>{ticket$.id.get()}</li>}
          </Satellite.Each>
        );
      }
      const { container, rerender } = render(
        <ErrorBoundary key="first">
          <Queue />
        </ErrorBoundary>,
      );
      expect(container.textContent).toBe('a');

      silenceErrorReports(() => {
        expect(() => act(() => queue$.set('invalid'))).not.toThrow();
      });
      expect(container.textContent).toBe('Caught: Invalid queue response');

      act(() => queue$.set([{ id: 'b' }, { id: 'c' }]));
      rerender(
        <ErrorBoundary key="retry">
          <Queue />
        </ErrorBoundary>,
      );
      expect(container.textContent).toBe('bc');
    });
  });

  describe('a labelled usePod()', () => {
    it('reports nothing for a pod whose component React never committed', () => {
      const events: InstrumentationEvent[] = [];
      listenForDevToolsEvents((event) => events.push(event));
      const NEVER_READY = new Promise<never>(() => {});
      let abandoned$: { set(value: string): void } | undefined;
      function Panel(): null {
        abandoned$ = usePod('placeholder', { identify: 'Open editor' });
        throw NEVER_READY;
      }
      render(
        <Suspense fallback="loading">
          <Panel />
        </Suspense>,
      );

      abandoned$?.set('abandoned document');

      expect(events).toEqual([]);
    });

    it('reports from the moment its component is on screen, and what it was given before', () => {
      const events: InstrumentationEvent[] = [];
      listenForDevToolsEvents((event) => events.push(event));
      const storage = { getItem: () => '"stored document"', setItem() {} };
      let draft$: { set(value: string): void } | undefined;
      function Panel() {
        const pod$ = usePod('placeholder', {
          identify: 'Open editor',
          persist: persist({ key: 'draft', storage }),
        });
        draft$ = pod$;
        return <span>{usePodValue(pod$)}</span>;
      }
      const { unmount } = render(<Panel />);
      expect(events.map((event) => event.value)).toEqual(['stored document']);

      act(() => draft$?.set('edited'));
      unmount();
      draft$?.set('written after it left');

      expect(events.map((event) => event.value)).toEqual(['stored document', 'edited']);
      expect(events[0]).toMatchObject({ source: 'usePod', identify: 'Open editor' });
    });
  });

  describe('useAsyncPod() after its component has left', () => {
    it('starts no request a cancel function asks for as the component unmounts', async () => {
      const requests: string[] = [];
      let request$: AsyncPod<string, [string]> | undefined;
      function App(): null {
        request$ = useAsyncPod(
          (id: string) => {
            if (id === 'original') {
              onCancel(() => {
                void request$?.fetch('retry');
              });
            }
            requests.push(id);
            return new Promise<string>(() => {});
          },
          { initialArgs: ['original'] },
        );
        return null;
      }
      const { unmount } = render(<App />);
      const stateWhileMounted = request$?.state.get();

      unmount();
      await request$?.fetch('later');

      expect(requests).toEqual(['original']);
      expect(request$?.state.get()).toBe(stateWhileMounted);
    });
  });

  describe('useAsyncPod() whose component leaves and comes back', () => {
    // (<StrictMode> mounts, unmounts and mounts again from React 18 on)
    it.runIf(canHydrateInParts)(
      'starts again with the arguments it had, not with those of a fetch that was ignored while it was gone',
      () => {
        const calls: string[] = [];
        let request$: AsyncPod<string, [string]> | undefined;
        function Profile(): null {
          request$ = useAsyncPod(
            (scope: string) => {
              calls.push(scope);
              onCancel((reason) => {
                if (reason.unmounted) {
                  void request$?.fetch('Ignored during cleanup');
                }
              });
              return new Promise<string>(() => {});
            },
            { initialArgs: ['Selected company'] },
          );
          return null;
        }

        render(
          <React.StrictMode>
            <Profile />
          </React.StrictMode>,
        );

        expect(calls).toEqual(['Selected company', 'Selected company']);
      },
    );

    it('remembers nothing of a fetch made on its pod after it left', async () => {
      const calls: string[] = [];
      let request$: AsyncPod<string, [string]> | undefined;
      function Profile(): null {
        request$ = useAsyncPod(
          async (scope: string) => {
            calls.push(scope);
            return scope;
          },
          { initialArgs: ['Selected company'] },
        );
        return null;
      }
      const { unmount } = render(<Profile />);
      unmount();

      await request$?.fetch('Ignored while it was gone');
      await request$?.refetch();

      expect(calls).toEqual(['Selected company']);
    });
  });

  describe('hydrating server HTML', () => {
    it.runIf(canHydrateInParts)(
      'renders what the HTML shows in a part that is hydrated after the pod changed, then the new value',
      async () => {
        const queue$ = pod('Triage');
        let finishLoading: () => void = () => {};
        let isLoaded = true;
        const loading = new Promise<void>((resolve) => {
          finishLoading = () => {
            isLoaded = true;
            resolve();
          };
        });
        function Shell() {
          return <output id="shell">{usePodValue(queue$)}</output>;
        }
        function PanelWithHook() {
          const queue = usePodValue(queue$);
          if (!isLoaded) {
            throw loading;
          }
          return <output id="hook">{queue}</output>;
        }
        function PanelWithSatellite() {
          if (!isLoaded) {
            throw loading;
          }
          return (
            <output id="satellite">
              <Satellite>{queue$}</Satellite>
            </output>
          );
        }
        const app = (
          <div>
            <Shell />
            <Suspense fallback={<p>loading</p>}>
              <PanelWithHook />
              <input id="draft" defaultValue="Server title" />
            </Suspense>
            <Suspense fallback={<p>loading</p>}>
              <PanelWithSatellite />
            </Suspense>
          </div>
        );
        const container = document.createElement('main');
        document.body.append(container);
        container.innerHTML = renderToString(app);
        const draft = container.querySelector<HTMLInputElement>('#draft');
        const recoverableErrors: unknown[] = [];

        // The two panels are not ready when the page is hydrated: React leaves their HTML alone
        isLoaded = false;
        // (Named in a variable: Vite would otherwise look the file up on React 16 and 17 too)
        const clientEntry = 'react-dom/client';
        const { hydrateRoot } = (await import(
          /* @vite-ignore */ clientEntry
        )) as typeof import('react-dom/client');
        const actAsync = (React as unknown as { act: AsyncAct }).act;
        let root: ReturnType<typeof hydrateRoot> | undefined;
        await actAsync(async () => {
          root = hydrateRoot(container, app, {
            onRecoverableError: (error) => recoverableErrors.push(error),
          });
        });
        if (draft !== null) {
          draft.value = 'Typed before hydration';
        }
        await actAsync(async () => {
          queue$.set('Support');
        });
        expect(container.querySelector('#shell')?.textContent).toBe('Support');
        expect(container.querySelector('#hook')?.textContent).toBe('Triage');

        await actAsync(async () => {
          finishLoading();
          await loading;
        });

        expect(recoverableErrors).toEqual([]);
        expect(container.querySelector('#hook')?.textContent).toBe('Support');
        expect(container.querySelector('#satellite')?.textContent).toBe('Support');
        expect(container.querySelector('#draft')).toBe(draft);
        expect(draft?.value).toBe('Typed before hydration');
        await actAsync(async () => {
          root?.unmount();
        });
      },
    );

    it('renders what the pods hold when a string is made of a component, also the second time', () => {
      const name$ = pod('Ada');
      function Greeting() {
        return (
          <p>
            {usePodValue(name$)} <Satellite>{name$}</Satellite>
          </p>
        );
      }
      expect(renderToString(<Greeting />)).toContain('Ada');

      name$.set('Grace');

      expect(renderToString(<Greeting />)).not.toContain('Ada');
      expect(renderToString(<Greeting />)).toContain('Grace');
    });
  });
});
