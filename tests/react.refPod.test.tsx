import React, { StrictMode, Suspense } from 'react';
import { renderToString } from 'react-dom/server';
import { afterEach, describe, expect, expectTypeOf, it, vi } from 'vitest';
import {
  persist,
  pod,
  restorePods,
  type InstrumentationEvent,
  type PodSource,
  type ReadonlyPod,
  type RefPod,
} from '../src';
import { setInstrumentationListener } from '../src/instrumentation';
import {
  Satellite,
  usePodValue,
  useRefPod,
  useSatellite,
  type ListPod,
  type SatelliteProps,
} from '../src/react';
import { listenForDevToolsEvents } from './helpers/devtoolsEvents';
import { act, cleanup, countSubscribers, render } from './helpers/reactHarness';

/** `hydrateRoot` exists from React 18 on (`react-dom/client` is named in a variable: 16 and 17 have no such file). */
const canHydrateRoot =
  typeof (React as { startTransition?: unknown }).startTransition === 'function';
type ClientEntry = typeof import('react-dom/client');
type AsyncAct = (work: () => Promise<void> | void) => Promise<void>;

function readGet(pod$: object): unknown {
  return (pod$ as { get?: unknown }).get;
}

describe('useRefPod()', () => {
  afterEach(() => {
    cleanup();
    restorePods();
    setInstrumentationListener(undefined);
  });

  it('creates one ref pod per component, and ignores the arguments of later renders', () => {
    const receivedPods: Array<RefPod<number>> = [];
    function Stopwatch({ start }: { start: number }) {
      const elapsed$ = useRefPod(start);
      receivedPods.push(elapsed$);
      return <span>{elapsed$.peek()}</span>;
    }
    const { container, rerender } = render(<Stopwatch start={1} />);

    rerender(<Stopwatch start={2} />);

    expect(new Set(receivedPods).size).toBe(1);
    expect(receivedPods[0].peek()).toBe(1);
    expect(container.textContent).toBe('1');
    expect(readGet(receivedPods[0])).toBeUndefined();
  });

  it('re-renders nothing when it is written, also where the render read it', () => {
    let renders = 0;
    let draft$: RefPod<{ title: string }> | undefined;
    function Editor() {
      renders += 1;
      draft$ = useRefPod({ title: 'Apollo' });
      return <span>{draft$.title.peek()}</span>;
    }
    const { container } = render(<Editor />);

    act(() => draft$?.title.set('Gemini'));

    expect(renders).toBe(1);
    expect(container.textContent).toBe('Apollo');
    expect(draft$?.title.peek()).toBe('Gemini');
    expect(countSubscribers(draft$ as object)).toBe(0);
  });

  it('is read by a satellite without waking it', () => {
    const query$ = pod('mars');
    const sent: string[] = [];
    let token$: RefPod<string> | undefined;
    function Search() {
      token$ = useRefPod('first');
      useSatellite(() => {
        sent.push(`${query$.get()} with ${token$?.peek()}`);
      });
      return null;
    }
    render(<Search />);

    act(() => token$?.set('second'));
    act(() => query$.set('venus'));

    expect(sent).toEqual(['mars with first', 'venus with second']);
  });

  it('keeps the latest callback for an effect to call, without re-running it', () => {
    const calls: string[] = [];
    let tick: () => void = () => {};
    function Ticker({ label }: { label: string }) {
      const onTick$ = useRefPod(() => calls.push(label));
      onTick$.set(() => () => calls.push(label));
      React.useEffect(() => {
        tick = () => onTick$.peek()();
      }, [onTick$]);
      return null;
    }
    const { rerender } = render(<Ticker label="first" />);
    tick();
    rerender(<Ticker label="second" />);
    tick();

    expect(calls).toEqual(['first', 'second']);
  });

  it('tells .onChange() listeners of each change', () => {
    const heard: number[] = [];
    let position$: RefPod<number> | undefined;
    function Scroller() {
      position$ = useRefPod(0);
      React.useEffect(() => position$?.onChange((position) => heard.push(position))[0], []);
      return null;
    }
    render(<Scroller />);

    act(() => position$?.set(120));
    act(() => position$?.set(240));

    expect(heard).toEqual([120, 240]);
  });

  describe('restorePods()', () => {
    it('leaves it out of a bare reset, and resets it when it is listed', () => {
      let draft$: RefPod<string> | undefined;
      function Editor() {
        draft$ = useRefPod('blank');
        return null;
      }
      render(<Editor />);
      act(() => draft$?.set('typed'));

      restorePods();
      expect(draft$?.peek()).toBe('typed');

      restorePods({ only: [draft$ as RefPod<string>] });
      expect(draft$?.peek()).toBe('blank');
    });
  });

  it('loads what was stored, with persist', () => {
    const storage = { getItem: () => '"stored"', setItem: vi.fn() };
    let draft$: RefPod<string> | undefined;
    function Editor() {
      const ref$ = useRefPod('blank', { persist: persist({ key: 'draft', storage }) });
      draft$ = ref$;
      return <span>{usePodValue(ref$.isHydrated) ? ref$.peek() : 'loading'}</span>;
    }
    const { container } = render(<Editor />);

    act(() => draft$?.set('edited'));

    expect(container.textContent).toBe('stored');
    expect(storage.setItem).toHaveBeenCalledWith('draft', '"edited"');
  });

  describe('DevTools', () => {
    it('reports as useRefPod/<identify> while its component is on screen', () => {
      const events: InstrumentationEvent[] = [];
      listenForDevToolsEvents((event) => events.push(event));
      let draft$: RefPod<string> | undefined;
      function Editor() {
        draft$ = useRefPod('blank', { identify: 'Draft' });
        return null;
      }
      const { unmount } = render(<Editor />);

      act(() => draft$?.set('typed'));
      unmount();
      draft$?.set('written after it left');

      expect(events).toEqual([{ source: 'useRefPod', identify: 'Draft', value: 'typed' }]);
    });

    it('reports nothing for a ref pod whose component React never committed', () => {
      const events: InstrumentationEvent[] = [];
      listenForDevToolsEvents((event) => events.push(event));
      const NEVER_READY = new Promise<never>(() => {});
      let abandoned$: RefPod<string> | undefined;
      function Panel(): null {
        abandoned$ = useRefPod('placeholder', { identify: 'Open editor' });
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
  });

  it('keeps one ref pod per component under <StrictMode>', () => {
    const receivedPods = new Set<RefPod<number>>();
    let renders = 0;
    function Counter() {
      renders += 1;
      const count$ = useRefPod(0);
      receivedPods.add(count$);
      return <button onClick={() => count$.set((count) => count + 1)}>{count$.peek()}</button>;
    }
    const { container, rerender } = render(
      <StrictMode>
        <Counter />
      </StrictMode>,
    );
    // Before React 19 the render <StrictMode> throws away at mount makes a ref pod of its
    // own, which nothing keeps; from the mount on, every render is given the committed one
    receivedPods.clear();
    act(() => container.querySelector('button')?.click());
    rerender(
      <StrictMode>
        <Counter />
      </StrictMode>,
    );

    expect(receivedPods.size).toBe(1);
    expect(Array.from(receivedPods)[0].peek()).toBe(1);
    expect(container.textContent).toBe('1');
    // (Rendered twice each time in development: the ref pod is made once all the same)
    expect(renders).toBeGreaterThanOrEqual(2);
  });

  describe('a string render and hydration', () => {
    function Greeting({ name }: { name: string }) {
      const greeted$ = useRefPod({ name, times: 1 });
      return (
        <p>
          Hello, {greeted$.name.peek()} ({greeted$.times.peek()})
        </p>
      );
    }

    it('renders what the ref pod was created with to a string', () => {
      // (React 16.8 and 17 mark the root element of a string render)
      const html = renderToString(<Greeting name="Ada" />).replace(' data-reactroot=""', '');
      expect(html).toBe('<p>Hello, <!-- -->Ada<!-- --> (<!-- -->1<!-- -->)</p>');
    });

    it.runIf(canHydrateRoot)('hydrates that HTML without a mismatch', async () => {
      const clientEntry = 'react-dom/client';
      const { hydrateRoot } = (await import(/* @vite-ignore */ clientEntry)) as ClientEntry;
      const reactAct = (React as unknown as { act: AsyncAct }).act;
      const container = document.createElement('main');
      document.body.append(container);
      container.innerHTML = renderToString(<Greeting name="Ada" />);
      const recoverableErrors: unknown[] = [];
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});

      let root: ReturnType<ClientEntry['hydrateRoot']> | undefined;
      await reactAct(() => {
        root = hydrateRoot(container, <Greeting name="Ada" />, {
          onRecoverableError: (error) => recoverableErrors.push(error),
        });
      });

      expect(recoverableErrors).toEqual([]);
      expect(consoleError).not.toHaveBeenCalled();
      expect(container.textContent).toBe('Hello, Ada (1)');
      consoleError.mockRestore();
      await reactAct(() => root?.unmount());
      container.remove();
    });
  });

  describe('the types', () => {
    it('are those of refPod()', () => {
      function Editor() {
        const draft$ = useRefPod({ title: 'Apollo' });
        const onSave$ = useRefPod((title: string) => title.length);
        expectTypeOf(draft$).toEqualTypeOf<RefPod<{ title: string }>>();
        expectTypeOf(draft$.title).toEqualTypeOf<RefPod<string>>();
        expectTypeOf(onSave$.peek()).toEqualTypeOf<(title: string) => number>();
        expectTypeOf(draft$).not.toHaveProperty('get');
        return null;
      }
      render(<Editor />);
    });

    it('do not let usePodValue(), <Satellite> or <Satellite.Each> take a ref pod', () => {
      expectTypeOf<RefPod<number>>().not.toMatchTypeOf<PodSource<number>>();
      expectTypeOf<RefPod<number>>().not.toMatchTypeOf<SatelliteProps['children']>();
      expectTypeOf<RefPod<number[]>>().not.toMatchTypeOf<ListPod>();
      expectTypeOf<RefPod<boolean>>().not.toMatchTypeOf<ReadonlyPod<boolean>>();
      expectTypeOf(usePodValue).parameter(0).not.toMatchTypeOf<RefPod<number>>();
    });
  });

  it('renders inside <Satellite> through .peek(), which subscribes nothing', () => {
    let renders = 0;
    let note$: RefPod<string> | undefined;
    function Note() {
      note$ = useRefPod('first');
      return (
        <Satellite>
          {() => {
            renders += 1;
            return <i>{note$?.peek()}</i>;
          }}
        </Satellite>
      );
    }
    const { container } = render(<Note />);

    act(() => note$?.set('second'));

    expect(renders).toBe(1);
    expect(container.textContent).toBe('first');
  });
});
