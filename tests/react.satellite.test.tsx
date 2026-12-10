import React, { StrictMode, useEffect, useLayoutEffect, type ReactNode } from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { pod, launchPods, restorePods, type InstrumentationEvent, type PodSource } from '../src';
import { setInstrumentationListener } from '../src/instrumentation';
import { listenForDevToolsEvents } from './helpers/devtoolsEvents';
import { Satellite, usePodValue } from '../src/react';
import { RenderTracker } from '../src/react/renderTracker';
import {
  act,
  cleanup,
  countSubscribers,
  ErrorBoundary,
  render,
  silenceErrorReports,
} from './helpers/reactHarness';

interface Commander {
  name: string;
}

describe('<Satellite>', () => {
  afterEach(() => {
    cleanup();
    restorePods();
    setInstrumentationListener(undefined);
  });

  describe('rendering', () => {
    it('renders a pod child as plain text with no wrapper element', () => {
      const count$ = pod(42);

      const { container } = render(<Satellite>{count$}</Satellite>);

      expect(container.innerHTML).toBe('42');
    });

    it('re-renders only itself when its pod changes, never the parent component', () => {
      const renderCounts = { total: 0 };
      const count$ = pod(0);
      function Total() {
        renderCounts.total += 1;
        return (
          <span>
            Total: <Satellite>{count$}</Satellite>
          </span>
        );
      }
      const { container } = render(<Total />);

      act(() => count$.set(1));
      act(() => count$.set(2));

      expect(container.innerHTML).toBe('<span>Total: 2</span>');
      expect(renderCounts.total).toBe(1);
    });

    it('re-renders the subtree of a render-function child when a pod it reads changes', () => {
      const renderCounts = { header: 0 };
      const count$ = pod(1);
      function Header() {
        renderCounts.header += 1;
        return <Satellite>{() => <h3>{count$.get()} active messages</h3>}</Satellite>;
      }
      const { container } = render(<Header />);
      expect(container.innerHTML).toBe('<h3>1 active messages</h3>');

      act(() => count$.set(3));

      expect(container.innerHTML).toBe('<h3>3 active messages</h3>');
      expect(renderCounts.header).toBe(1);
    });

    it('uses the latest render function when the parent re-renders with a new prop', () => {
      const count$ = pod(2);
      function Header({ noun }: { noun: string }) {
        return (
          <Satellite>
            {() => (
              <h3>
                {count$.get()} {noun}
              </h3>
            )}
          </Satellite>
        );
      }
      const { container, rerender } = render(<Header noun="messages" />);

      rerender(<Header noun="alerts" />);

      expect(container.innerHTML).toBe('<h3>2 alerts</h3>');
    });
  });

  describe('how often the render function runs', () => {
    it('runs exactly once on mount', () => {
      const renderCalls = { count: 0 };
      const count$ = pod(0);

      render(
        <Satellite>
          {() => {
            renderCalls.count += 1;
            return <b>{count$.get()}</b>;
          }}
        </Satellite>,
      );

      expect(renderCalls.count).toBe(1);
    });

    it('runs exactly once per change', () => {
      const renderCalls = { count: 0 };
      const count$ = pod(0);
      const { container } = render(
        <Satellite>
          {() => {
            renderCalls.count += 1;
            return <b>{count$.get()}</b>;
          }}
        </Satellite>,
      );

      act(() => count$.set(1));
      act(() => count$.set(2));

      expect(container.textContent).toBe('2');
      expect(renderCalls.count).toBe(3);
    });

    it('runs once for several pods changed inside one launchPods()', () => {
      const renderCalls = { count: 0 };
      const firstName$ = pod('Ada');
      const lastName$ = pod('Lovelace');
      const { container } = render(
        <Satellite>
          {() => {
            renderCalls.count += 1;
            return `${firstName$.get()} ${lastName$.get()}`;
          }}
        </Satellite>,
      );

      act(() => {
        launchPods(() => {
          firstName$.set('Grace');
          lastName$.set('Hopper');
        });
      });

      expect(container.textContent).toBe('Grace Hopper');
      expect(renderCalls.count).toBe(2);
    });

    it('is never called when a change happens but React has not rendered yet', () => {
      const renderCalls = { count: 0 };
      const count$ = pod(0);
      const { container } = render(
        <Satellite>
          {() => {
            renderCalls.count += 1;
            return <b>{count$.get()}</b>;
          }}
        </Satellite>,
      );

      act(() => {
        count$.set(1);
        // The pod changed, but only React's render may run the render function
        expect(renderCalls.count).toBe(1);
        count$.set(2);
      });

      expect(container.textContent).toBe('2');
      expect(renderCalls.count).toBe(2);
    });

    it('runs once more when a change is reverted inside one launch, because pod versions moved', () => {
      const renderCalls = { count: 0 };
      const count$ = pod(0);
      const { container } = render(
        <Satellite>
          {() => {
            renderCalls.count += 1;
            return <b>{count$.get()}</b>;
          }}
        </Satellite>,
      );

      act(() => {
        launchPods(() => {
          count$.set(1);
          count$.set(0);
        });
      });

      expect(container.textContent).toBe('0');
      expect(renderCalls.count).toBe(2);
    });

    it('does not run when a computed pod it reads is recalculated to an equal value', () => {
      const renderCalls = { count: 0 };
      const count$ = pod(2);
      const isEven$ = pod(() => count$.get() % 2 === 0);
      const { container } = render(
        <Satellite>
          {() => {
            renderCalls.count += 1;
            return isEven$.get() ? 'even' : 'odd';
          }}
        </Satellite>,
      );

      act(() => count$.set(4));
      expect(renderCalls.count).toBe(1);

      act(() => count$.set(5));
      expect(container.textContent).toBe('odd');
      expect(renderCalls.count).toBe(2);
    });

    it('does not run when an unrelated pod changes', () => {
      const renderCalls = { count: 0 };
      const appState$ = pod({ theme: 'dark', count: 0 });
      render(
        <Satellite>
          {() => {
            renderCalls.count += 1;
            return appState$.theme.get();
          }}
        </Satellite>,
      );

      act(() => appState$.count.set(1));

      expect(renderCalls.count).toBe(1);
    });

    it('shows the new first item after an insertion at the front when it reads list$[0]', () => {
      const messages$ = pod([{ id: 1, text: 'Liftoff' }]);
      const { container } = render(<Satellite>{() => messages$[0].get()?.text}</Satellite>);
      expect(container.textContent).toBe('Liftoff');

      act(() => messages$.set([{ id: 0, text: 'Countdown' }, ...messages$.peek()]));

      expect(container.textContent).toBe('Countdown');
    });
  });

  describe('when the parent unmounts it in the same update (zombie children)', () => {
    it('does not call the render function again when its data disappears in the same launch', () => {
      const renderCalls = { count: 0 };
      const showCommander$ = pod(true);
      const commander$ = pod<Commander | undefined>({ name: 'Ada' });
      function CommanderPanel() {
        const showCommander = usePodValue(showCommander$);
        if (!showCommander) {
          return <i>No commander</i>;
        }
        return (
          <Satellite>
            {() => {
              renderCalls.count += 1;
              // Would throw on `undefined` if it were ever called for the removed commander
              return (commander$.get() as Commander).name;
            }}
          </Satellite>
        );
      }
      const { container } = render(<CommanderPanel />);
      expect(container.textContent).toBe('Ada');

      act(() => {
        launchPods(() => {
          showCommander$.set(false);
          commander$.set(undefined);
        });
      });

      expect(container.innerHTML).toBe('<i>No commander</i>');
      expect(renderCalls.count).toBe(1);
    });

    it('does not call the render function again when the parent hides it because of the same pod', () => {
      const renderCalls = { count: 0 };
      const crew$ = pod<{ commander: Commander | undefined }>({ commander: { name: 'Ada' } });
      function CommanderPanel() {
        const hasCommander = usePodValue(() => crew$.commander.get() !== undefined);
        if (!hasCommander) {
          return <i>No commander</i>;
        }
        return (
          <Satellite>
            {() => {
              renderCalls.count += 1;
              return (crew$.commander.get() as Commander).name;
            }}
          </Satellite>
        );
      }
      const { container } = render(<CommanderPanel />);

      act(() => crew$.commander.set(undefined));

      expect(container.innerHTML).toBe('<i>No commander</i>');
      expect(renderCalls.count).toBe(1);
    });
  });

  describe('errors', () => {
    it('surfaces an error thrown by the render function during a re-render to an error boundary', () => {
      const count$ = pod(1);
      const { container } = render(
        <ErrorBoundary>
          <Satellite>
            {() => {
              if (count$.get() > 1) {
                throw new Error('Too many engines');
              }
              return <b>{count$.get()}</b>;
            }}
          </Satellite>
        </ErrorBoundary>,
      );
      expect(container.innerHTML).toBe('<b>1</b>');

      silenceErrorReports(() => act(() => count$.set(2)));

      expect(container.textContent).toBe('Caught: Too many engines');
      expect(countSubscribers(count$)).toBe(0);
    });
  });

  describe('instrumentation', () => {
    it('reports nothing on mount', () => {
      const events: InstrumentationEvent[] = [];
      listenForDevToolsEvents((event) => events.push(event));
      const count$ = pod(1);

      render(<Satellite identify="Message header">{count$}</Satellite>);

      expect(events).toEqual([]);
    });

    it('reports a labelled pod child as a Satellite event carrying the new value on each update', () => {
      const events: InstrumentationEvent[] = [];
      listenForDevToolsEvents((event) => events.push(event));
      const count$ = pod(1);
      render(<Satellite identify="Message header">{count$}</Satellite>);

      act(() => count$.set(2));
      act(() => count$.set(3));

      expect(events).toEqual([
        {
          source: 'Satellite',
          identify: 'Message header',
          value: 2,
          triggeredBy: ['(unlabelled pod)'],
        },
        {
          source: 'Satellite',
          identify: 'Message header',
          value: 3,
          triggeredBy: ['(unlabelled pod)'],
        },
      ]);
    });

    it('reports a labelled render-function child as a Satellite event without a value', () => {
      const events: InstrumentationEvent[] = [];
      listenForDevToolsEvents((event) => events.push(event));
      const count$ = pod(1, { identify: 'Count' });
      render(<Satellite identify="Message header">{() => <h3>{count$.get()}</h3>}</Satellite>);

      act(() => count$.set(2));

      expect(events).toEqual([
        { source: 'pod', identify: 'Count', value: 2 },
        { source: 'Satellite', identify: 'Message header', triggeredBy: ['Count'] },
      ]);
      expect(events[1].value).toBeUndefined();
    });

    it('reports nothing for an unlabelled Satellite', () => {
      const events: InstrumentationEvent[] = [];
      listenForDevToolsEvents((event) => events.push(event));
      const count$ = pod(1);
      const { container } = render(
        <div>
          <Satellite>{count$}</Satellite>
          <Satellite>{() => <b>{count$.get()}</b>}</Satellite>
        </div>,
      );

      act(() => count$.set(2));

      expect(container.textContent).toBe('22');
      expect(events).toEqual([]);
    });

    it('reports one event per update inside <StrictMode>, and none on mount', () => {
      const events: InstrumentationEvent[] = [];
      listenForDevToolsEvents((event) => events.push(event));
      const count$ = pod(1);
      render(
        <StrictMode>
          <Satellite identify="Message header">{count$}</Satellite>
        </StrictMode>,
      );
      expect(events).toEqual([]);

      act(() => count$.set(2));

      expect(events).toEqual([
        {
          source: 'Satellite',
          identify: 'Message header',
          value: 2,
          triggeredBy: ['(unlabelled pod)'],
        },
      ]);
    });
  });

  describe('instrumentation of a render React does not commit', () => {
    const startTransition = (React as { startTransition?: (work: () => void) => void })
      .startTransition;
    const itWithTransitions = it.skipIf(startTransition === undefined);
    const NEVER_READY = new Promise<never>(() => {});

    /** A labelled `<Satellite>` whose label a transition changes, in a render that then suspends. */
    function renderRelabelled() {
      const count$ = pod(1);
      let setLabel: (label: string) => void = () => {};
      function Barrier({ label }: { label: string }): null {
        if (label === 'Preview header') {
          throw NEVER_READY;
        }
        return null;
      }
      function App() {
        const [label, setState] = React.useState('Message header');
        setLabel = setState;
        return (
          <React.Suspense fallback={<i>loading</i>}>
            <Satellite identify={label}>{count$}</Satellite>
            <Barrier label={label} />
          </React.Suspense>
        );
      }
      const result = render(<App />);
      return {
        ...result,
        count$,
        preview: () => act(() => startTransition?.(() => setLabel('Preview header'))),
      };
    }

    itWithTransitions('reports nothing for a render that suspends under another label', () => {
      const events: InstrumentationEvent[] = [];
      listenForDevToolsEvents((event) => events.push(event));
      const { preview } = renderRelabelled();

      preview();

      expect(events).toEqual([]);
    });

    itWithTransitions('reports the next change under the label on screen', () => {
      const events: InstrumentationEvent[] = [];
      listenForDevToolsEvents((event) => events.push(event));
      const { container, count$, preview } = renderRelabelled();
      preview();

      act(() => count$.set(2));

      expect(container.textContent).toBe('2');
      expect(events).toEqual([
        {
          source: 'Satellite',
          identify: 'Message header',
          value: 2,
          triggeredBy: ['(unlabelled pod)'],
        },
      ]);
    });

    it('reports nothing from an update render until a commit, and then under the label of the render committed', () => {
      const events: InstrumentationEvent[] = [];
      listenForDevToolsEvents((event) => events.push(event));
      const count$ = pod(1);
      const tracker = new RenderTracker();
      tracker.renderTracked(count$, 'Message header');
      act(() => count$.set(2));
      tracker.getSnapshot();

      // A render React does not commit, under another label, then the one it commits
      tracker.renderTracked(count$, 'Preview header');
      expect(events).toEqual([]);
      tracker.renderTracked(count$, 'Message header');
      // React subscribes again when it commits a render that is to report
      tracker.subscribeStore(() => {})();
      tracker.subscribeStore(() => {})();

      expect(events).toEqual([
        {
          source: 'Satellite',
          identify: 'Message header',
          value: 2,
          triggeredBy: ['(unlabelled pod)'],
        },
      ]);
    });

    it('reports the next change once a label is given after it mounted', () => {
      const events: InstrumentationEvent[] = [];
      listenForDevToolsEvents((event) => events.push(event));
      const count$ = pod(1);
      const { rerender } = render(<Satellite>{count$}</Satellite>);
      rerender(<Satellite identify="Message header">{count$}</Satellite>);

      act(() => count$.set(2));

      expect(events).toEqual([
        {
          source: 'Satellite',
          identify: 'Message header',
          value: 2,
          triggeredBy: ['(unlabelled pod)'],
        },
      ]);
    });

    it('reports under a label it was given instead, from the commit that carries it', () => {
      const events: InstrumentationEvent[] = [];
      listenForDevToolsEvents((event) => events.push(event));
      const count$ = pod(1);
      const { rerender } = render(<Satellite identify="Message header">{count$}</Satellite>);
      act(() => count$.set(2));
      rerender(<Satellite identify="Thread header">{count$}</Satellite>);

      act(() => count$.set(3));

      expect(events.map((event) => [event.identify, event.value])).toEqual([
        ['Message header', 2],
        ['Thread header', 3],
      ]);
    });

    it('reports a render function the same way once it is labelled later', () => {
      const events: InstrumentationEvent[] = [];
      listenForDevToolsEvents((event) => events.push(event));
      const count$ = pod(1, { identify: 'Count' });
      const renderCount = () => <b>{count$.get()}</b>;
      const { rerender } = render(<Satellite>{renderCount}</Satellite>);
      rerender(<Satellite identify="Message header">{renderCount}</Satellite>);

      act(() => count$.set(2));

      expect(events).toEqual([
        { source: 'pod', identify: 'Count', value: 2 },
        { source: 'Satellite', identify: 'Message header', triggeredBy: ['Count'] },
      ]);
    });

    it('reports nothing once its label is taken away', () => {
      const events: InstrumentationEvent[] = [];
      listenForDevToolsEvents((event) => events.push(event));
      const count$ = pod(1);
      const { rerender } = render(<Satellite identify="Message header">{count$}</Satellite>);
      rerender(<Satellite>{count$}</Satellite>);

      act(() => count$.set(2));

      expect(events).toEqual([]);
    });
  });

  describe('timing', () => {
    it('does not miss an update made in a child effect before it subscribed', () => {
      const status$ = pod('idle');
      function StartOnMount() {
        // Child effects run before the parent's, so the Satellite has not subscribed yet
        useEffect(() => {
          status$.set('launched');
        }, []);
        return null;
      }

      const { container } = render(
        <Satellite>
          {() => (
            <span>
              {status$.get()}
              <StartOnMount />
            </span>
          )}
        </Satellite>,
      );

      expect(container.textContent).toBe('launched');
    });

    it('does not miss an update made in a child layout effect before it subscribed', () => {
      const status$ = pod('idle');
      function StartOnLayout() {
        useLayoutEffect(() => {
          status$.set('launched');
        }, []);
        return null;
      }

      const { container } = render(
        <Satellite>
          {() => (
            <span>
              {status$.get().toUpperCase()}
              <StartOnLayout />
            </span>
          )}
        </Satellite>,
      );

      expect(container.textContent).toBe('LAUNCHED');
    });
  });

  describe('switching the child', () => {
    function Label({ source }: { source: PodSource<ReactNode> }) {
      return <Satellite>{source}</Satellite>;
    }

    it('renders the new pod and stops reacting to the old one', () => {
      const morningGreeting$ = pod('Good morning');
      const eveningGreeting$ = pod('Good evening');
      const { container, rerender } = render(<Label source={morningGreeting$} />);

      rerender(<Label source={eveningGreeting$} />);
      expect(container.textContent).toBe('Good evening');
      expect(countSubscribers(morningGreeting$)).toBe(0);

      act(() => morningGreeting$.set('Hello'));
      expect(container.textContent).toBe('Good evening');

      act(() => eveningGreeting$.set('Good night'));
      expect(container.textContent).toBe('Good night');
    });

    it('switches from a pod to a render function and back, reacting to each', () => {
      const greeting$ = pod('Hello');
      const count$ = pod(1);
      const renderCount = () => <b>{count$.get()}</b>;
      const { container, rerender } = render(<Label source={greeting$} />);

      rerender(<Label source={renderCount} />);
      expect(container.innerHTML).toBe('<b>1</b>');
      expect(countSubscribers(greeting$)).toBe(0);
      act(() => count$.set(2));
      expect(container.innerHTML).toBe('<b>2</b>');

      rerender(<Label source={greeting$} />);
      expect(countSubscribers(count$)).toBe(0);
      act(() => greeting$.set('Goodbye'));
      expect(container.innerHTML).toBe('Goodbye');
    });
  });

  describe('with a child that is not a plain pod', () => {
    it('reacts through the tracked .get() of an object that is not a pod', () => {
      const count$ = pod(2);
      const doubledCount = { get: () => count$.get() * 2 } as unknown as PodSource<ReactNode>;
      const { container, unmount } = render(<Satellite>{doubledCount}</Satellite>);
      expect(container.textContent).toBe('4');

      act(() => count$.set(5));
      expect(container.textContent).toBe('10');

      unmount();
      expect(countSubscribers(count$)).toBe(0);
    });

    it('renders a computed pod child and follows its dependencies', () => {
      const count$ = pod(2);
      const label$ = pod(() => `${count$.get()} active`);
      const { container } = render(<Satellite>{label$}</Satellite>);
      expect(container.innerHTML).toBe('2 active');

      act(() => count$.set(5));

      expect(container.innerHTML).toBe('5 active');
    });

    it('subscribes to a computed pod child, which subscribes to its own dependencies, until unmount', () => {
      const firstName$ = pod('Ada');
      const lastName$ = pod('Lovelace');
      const fullName$ = pod(() => `${firstName$.get()} ${lastName$.get()}`);
      const { unmount } = render(<Satellite>{fullName$}</Satellite>);
      expect(countSubscribers(fullName$)).toBe(1);
      expect(countSubscribers(firstName$)).toBe(1);
      expect(countSubscribers(lastName$)).toBe(1);

      unmount();

      expect(countSubscribers(fullName$)).toBe(0);
      expect(countSubscribers(firstName$)).toBe(0);
      expect(countSubscribers(lastName$)).toBe(0);
    });
  });

  describe('unmounting', () => {
    it('leaves no subscriptions behind after unmount, also inside <StrictMode>', () => {
      const count$ = pod(0);
      const { unmount } = render(
        <StrictMode>
          <Satellite>{count$}</Satellite>
          <Satellite>{() => <b>{count$.get()}</b>}</Satellite>
        </StrictMode>,
      );
      expect(countSubscribers(count$)).toBe(2);

      unmount();

      expect(countSubscribers(count$)).toBe(0);
    });

    it('ignores an update queued in a launch for a Satellite that unmounts before the launch closes', () => {
      const renderCalls = { count: 0 };
      const count$ = pod(0);
      const { container, unmount } = render(
        <Satellite>
          {() => {
            renderCalls.count += 1;
            return <b>{count$.get()}</b>;
          }}
        </Satellite>,
      );

      launchPods(() => {
        count$.set(1);
        unmount();
      });

      expect(renderCalls.count).toBe(1);
      expect(container.innerHTML).toBe('');
      expect(countSubscribers(count$)).toBe(0);
    });
  });
});
