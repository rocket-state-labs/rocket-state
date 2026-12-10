import React, { Suspense, useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { pod, restorePods, type ComputedPod, type Pod, type ReadonlyPod } from '../src';
import { Satellite, usePod, usePodValue, useSyncedPod } from '../src/react';
import { act, cleanup, render } from './helpers/reactHarness';

/** React 18+ only: lets a test mark an update as a transition. */
const startTransition = (React as { startTransition?: (work: () => void) => void }).startTransition;
const itWithTransitions = it.skipIf(startTransition === undefined);

/** Thrown by a component that is not ready: React keeps what is on screen and waits. */
const NEVER_READY = new Promise<never>(() => {});

const keepsTheLargest = (next: number, previous: number): boolean => next > previous;

/**
 * Renders a synced pod of `value` in a root of its own, inside a `<Suspense>`
 * boundary. `preview(value)` gives it another value in a transition, and the
 * component throws `NEVER_READY` for any value but the first, so React renders it
 * and never commits it; `cancel()` puts the first value back with an ordinary update.
 */
function renderWaitingPreview<T>(
  firstValue: T,
  onRender: (synced$: ReadonlyPod<T>) => void = () => {},
) {
  let setScreen: (screen: { value: T }) => void = () => {};
  function Work({ value }: { value: T }) {
    const synced$ = useSyncedPod(value);
    onRender(synced$);
    if (!Object.is(value, firstValue)) {
      throw NEVER_READY;
    }
    return null;
  }
  function App() {
    // (An object, so that putting the first value back is an update React renders)
    const [screen, setState] = useState({ value: firstValue });
    setScreen = setState;
    return (
      <Suspense fallback={<p>waiting</p>}>
        <Work value={screen.value} />
      </Suspense>
    );
  }
  render(<App />);
  return {
    preview: (value: T) => act(() => startTransition?.(() => setScreen({ value }))),
    cancel: () => act(() => setScreen({ value: firstValue })),
  };
}

describe('taking back a preview React never commits', () => {
  afterEach(() => {
    cleanup();
    restorePods();
  });

  describe('gives back only what was worked out from it', () => {
    itWithTransitions('leaves a computed pod of another root as ordinary writes left it', () => {
      const inbound$ = pod(10);
      const accepted$ = pod(() => inbound$.get(), keepsTheLargest);
      const heard: number[] = [];
      function Stock() {
        return <p>{usePodValue(accepted$)}</p>;
      }
      const stock = render(<Stock />);
      accepted$.onChange((value) => heard.push(value));
      const { preview, cancel } = renderWaitingPreview('committed');

      preview('proposed');
      act(() => inbound$.set(16));
      act(() => inbound$.set(12));
      cancel();

      expect(accepted$.peek()).toBe(16);
      expect(stock.container.textContent).toBe('16');
      expect(heard).toEqual([16]);
    });

    itWithTransitions('takes back each of two waiting previews for itself', () => {
      let first$: ComputedPod<number> | undefined;
      let second$: ComputedPod<number> | undefined;
      const first = renderWaitingPreview(10, (synced$) => {
        first$ ??= pod(() => synced$.get(), keepsTheLargest);
        first$.peek();
      });
      const second = renderWaitingPreview(20, (synced$) => {
        second$ ??= pod(() => synced$.get(), keepsTheLargest);
        second$.peek();
      });

      first.preview(100);
      second.preview(200);
      second.cancel();
      expect(first$?.peek()).toBe(100);
      expect(second$?.peek()).toBe(20);
      first.cancel();

      expect(first$?.peek()).toBe(10);
    });

    itWithTransitions(
      'works out again, from what is true now, a computed pod that read the preview and another pod',
      () => {
        const bonus$ = pod(0);
        let total$: ComputedPod<number> | undefined;
        const asked: Array<[number, number]> = [];
        const { preview, cancel } = renderWaitingPreview(10, (synced$) => {
          total$ ??= pod(
            () => synced$.get() + bonus$.get(),
            (next, previous) => {
              asked.push([next, previous]);
              return next > previous;
            },
          );
          total$.peek();
        });

        preview(100);
        act(() => bonus$.set(5));
        total$?.peek();
        cancel();

        // (Its comparator is asked about what it held before the preview came in)
        expect(total$?.peek()).toBe(15);
        expect(asked[asked.length - 1]).toEqual([15, 10]);
      },
    );
  });

  describe('in the copy of a computed list', () => {
    interface Item {
      id: string;
      title: string;
    }
    const FIRST: Item = { id: 'a', title: 'Original approval' };
    const SECOND: Item = { id: 'b', title: 'Second item' };
    const SCREENS = {
      initial: [FIRST, SECOND],
      preview: [SECOND, { id: 'scratch', title: 'Proposal only' }],
      cancelled: [FIRST, SECOND],
      approved: [{ ...FIRST, title: 'Approved live edit' }, SECOND],
    };
    type Screen = keyof typeof SCREENS;

    itWithTransitions(
      'keeps the row pod an editor holds attached, and tells it nothing, when a removal is cancelled',
      () => {
        let selected$: Pod<Item> | undefined;
        let setScreen: (screen: Screen) => void = () => {};
        const heard: unknown[] = [];
        function Table({ screen }: { screen: Screen }) {
          const raw$ = useSyncedPod(SCREENS[screen]);
          const projected$ = usePod(() => raw$.get().filter((item) => item.id !== 'archived'));
          return (
            <Satellite.Each pod={projected$} keyExtractor={(item) => item.id}>
              {(item$) => {
                if (item$.id.get() === 'a') {
                  selected$ ??= item$ as unknown as Pod<Item>;
                }
                return <b>{item$.title.get()}</b>;
              }}
            </Satellite.Each>
          );
        }
        function Marker({ screen }: { screen: Screen }) {
          if (screen === 'preview') {
            throw NEVER_READY;
          }
          return null;
        }
        function Editor() {
          return <i>{usePodValue(() => selected$?.title.get())}</i>;
        }
        function App() {
          const [screen, setState] = useState<Screen>('initial');
          setScreen = setState;
          return (
            <>
              <Suspense fallback={<p>waiting</p>}>
                <Table screen={screen} />
                <Marker screen={screen} />
              </Suspense>
              <Editor />
            </>
          );
        }
        const { container } = render(<App />);
        selected$?.title.onChange((title) => heard.push(title ?? '(detached)'));
        act(() => setScreen('initial'));

        act(() => startTransition?.(() => setScreen('preview')));
        act(() => setScreen('cancelled'));
        expect(selected$?.title.peek()).toBe('Original approval');
        expect(heard).toEqual([]);
        act(() => setScreen('approved'));

        expect(selected$?.title.peek()).toBe('Approved live edit');
        expect(heard).toEqual(['Approved live edit']);
        expect(container.querySelector('i')?.textContent).toBe('Approved live edit');
      },
    );
  });
});
