import React, { StrictMode, type ReactNode } from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { launchPods, pod, restorePods, type ReadonlyPod } from '../src';
import { Satellite, usePodValue } from '../src/react';
import { act, cleanup, countSubscribers, render } from './helpers/reactHarness';

interface Point {
  id: number;
  x: number;
  y: number;
}

/** A component of the app's own, around what the row shows. */
function Row({ children }: { children: ReactNode }) {
  return <div className="row">{children}</div>;
}

/**
 * The shape a table of derived figures has: every row shows fields of its own item,
 * a pod the list knows nothing about, and a figure worked out from both, in line.
 *
 *   <Satellite.Each pod={points$}>
 *     {(point$) => (
 *       <Row>
 *         <div>{point$.x.get()}</div>
 *         <div>{point$.y.get()}</div>
 *         <div>{scale$.get()}</div>
 *         <div>{scale$.get() / point$.x.get()}</div>
 *       </Row>
 *     )}
 *   </Satellite.Each>
 */
describe('<Satellite.Each> rows that read their item, another pod, and a figure worked out from both', () => {
  afterEach(() => {
    cleanup();
    restorePods();
  });

  function createPoints(): Point[] {
    return [
      { id: 1, x: 2, y: 10 },
      { id: 2, x: 4, y: 20 },
      { id: 3, x: 8, y: 30 },
    ];
  }

  /** Renders the table over `shown$` and counts how often each row's function ran, by id. */
  function renderTable(
    shown$: ReadonlyPod<Point[]>,
    scale$: ReadonlyPod<number>,
    isStrict = false,
  ) {
    const renderCounts = new Map<number, number>();
    const table = (
      <Satellite.Each pod={shown$} keyExtractor={(point) => point.id}>
        {(point$) => {
          const id = point$.id.peek();
          renderCounts.set(id, (renderCounts.get(id) ?? 0) + 1);
          return (
            <Row>
              <div>{point$.x.get()}</div>
              <div>{point$.y.get()}</div>
              <div>{scale$.get()}</div>
              <div>{scale$.get() / point$.x.get()}</div>
            </Row>
          );
        }}
      </Satellite.Each>
    );
    const view = render(isStrict ? <StrictMode>{table}</StrictMode> : table);
    const readRows = (): string[] =>
      Array.from(view.container.querySelectorAll('.row')).map((row) =>
        Array.from(row.children)
          .map((cell) => cell.textContent)
          .join(' | '),
      );
    return { ...view, renderCounts, readRows };
  }
  const rendersOf = (renderCounts: Map<number, number>) =>
    [1, 2, 3].map((id) => renderCounts.get(id));

  describe.each([
    ['a list that is written to', false],
    ['a computed list', true],
  ])('over %s', (_, isComputed) => {
    function createTable(isStrict = false) {
      const points$ = pod(createPoints());
      const scale$ = pod(16);
      const shown$ = isComputed ? pod(() => points$.get().filter((point) => point.x > 0)) : points$;
      return { points$, scale$, ...renderTable(shown$, scale$, isStrict) };
    }

    it('shows all four figures of every row', () => {
      const { readRows } = createTable();
      expect(readRows()).toEqual(['2 | 10 | 16 | 8', '4 | 20 | 16 | 4', '8 | 30 | 16 | 2']);
    });

    it('renders one row when a field of its item changes, and its figure follows', () => {
      const { points$, readRows, renderCounts } = createTable();

      act(() => points$[1].x.set(16));

      expect(readRows()).toEqual(['2 | 10 | 16 | 8', '16 | 20 | 16 | 1', '8 | 30 | 16 | 2']);
      expect(rendersOf(renderCounts)).toEqual([1, 2, 1]);
    });

    it('renders one row when a field of its item changes that only one cell shows', () => {
      const { points$, readRows, renderCounts } = createTable();

      act(() => points$[2].y.set(99));

      expect(readRows()[2]).toBe('8 | 99 | 16 | 2');
      expect(rendersOf(renderCounts)).toEqual([1, 1, 2]);
    });

    it('renders every row once when the other pod changes', () => {
      const { scale$, readRows, renderCounts } = createTable();

      act(() => scale$.set(32));

      expect(readRows()).toEqual(['2 | 10 | 32 | 16', '4 | 20 | 32 | 8', '8 | 30 | 32 | 4']);
      expect(rendersOf(renderCounts)).toEqual([2, 2, 2]);
    });

    it('renders each row once for a launch that changes the other pod and items together', () => {
      const { points$, scale$, readRows, renderCounts } = createTable();

      act(() => {
        launchPods(() => {
          scale$.set(64);
          points$[0].x.set(1);
          points$[2].y.set(0);
        });
      });

      expect(readRows()).toEqual(['1 | 10 | 64 | 64', '4 | 20 | 64 | 16', '8 | 0 | 64 | 8']);
      expect(rendersOf(renderCounts)).toEqual([2, 2, 2]);
    });

    it('keeps following both after rows are added and removed', () => {
      const { points$, scale$, readRows, renderCounts } = createTable();

      act(() => points$.remove((point) => point.id === 1));
      act(() => points$.push({ id: 4, x: 32, y: 40 }));
      act(() => scale$.set(64));
      act(() => points$[1].x.set(16));

      expect(readRows()).toEqual(['4 | 20 | 64 | 16', '16 | 30 | 64 | 4', '32 | 40 | 64 | 2']);
      // Rows 2 and 3 were there from the start: once each for the new scale, row 3 once more for its x
      expect([renderCounts.get(2), renderCounts.get(3), renderCounts.get(4)]).toEqual([2, 3, 2]);
    });

    it('does the same inside <StrictMode>', () => {
      const { points$, scale$, readRows } = createTable(true);

      act(() => scale$.set(32));
      act(() => points$[0].x.set(4));

      expect(readRows()).toEqual(['4 | 10 | 32 | 8', '4 | 20 | 32 | 8', '8 | 30 | 32 | 4']);
    });

    it('stops listening to the other pod and to the list when it leaves the screen', () => {
      const { points$, scale$, unmount } = createTable();
      expect(countSubscribers(scale$)).toBeGreaterThan(0);

      unmount();

      expect(countSubscribers(scale$)).toBe(0);
      expect(countSubscribers(points$)).toBe(0);
    });
  });

  it('follows another pod that is itself computed, and a field of a computed pod', () => {
    const points$ = pod(createPoints());
    const settings$ = pod({ scale: 16, unit: 'px' });
    const doubledScale$ = pod(() => settings$.scale.get() * 2);
    const summary$ = pod(() => ({ unit: settings$.unit.get(), count: points$.length.get() }));
    const renderCounts = new Map<number, number>();
    const { container } = render(
      <Satellite.Each pod={points$} keyExtractor={(point) => point.id}>
        {(point$) => {
          const id = point$.id.peek();
          renderCounts.set(id, (renderCounts.get(id) ?? 0) + 1);
          return (
            <Row>
              {doubledScale$.get() / point$.x.get()}
              {summary$.unit.get()}
            </Row>
          );
        }}
      </Satellite.Each>,
    );
    const readRows = () =>
      Array.from(container.querySelectorAll('.row')).map((row) => row.textContent);
    expect(readRows()).toEqual(['16px', '8px', '4px']);

    act(() => settings$.unit.set('pt'));
    expect(readRows()).toEqual(['16pt', '8pt', '4pt']);
    expect(rendersOf(renderCounts)).toEqual([2, 2, 2]);

    // The count is a field of `summary$` no row reads: adding a row renders no other row
    act(() => points$.push({ id: 4, x: 32, y: 0 }));
    expect(rendersOf(renderCounts)).toEqual([2, 2, 2]);
    expect(readRows()).toEqual(['16pt', '8pt', '4pt', '1pt']);
  });

  it('updates only the cell, not the row, when each figure is its own <Satellite>', () => {
    const points$ = pod(createPoints());
    const scale$ = pod(16);
    const renderCounts = new Map<number, number>();
    const { container } = render(
      <Satellite.Each pod={points$} keyExtractor={(point) => point.id}>
        {(point$) => {
          const id = point$.id.peek();
          renderCounts.set(id, (renderCounts.get(id) ?? 0) + 1);
          return (
            <Row>
              <div>
                <Satellite>{point$.x}</Satellite>
              </div>
              <div>
                <Satellite>{() => scale$.get() / point$.x.get()}</Satellite>
              </div>
            </Row>
          );
        }}
      </Satellite.Each>,
    );

    act(() => scale$.set(32));
    act(() => points$[0].x.set(4));

    expect(container.querySelector('.row')?.textContent).toBe('48');
    expect(rendersOf(renderCounts)).toEqual([1, 1, 1]);
  });

  it('follows a component of the row that reads through usePodValue', () => {
    const points$ = pod(createPoints());
    const scale$ = pod(16);
    function Ratio({ point$ }: { point$: ReadonlyPod<Point> }) {
      return <div className="row">{usePodValue(() => scale$.get() / point$.x.get())}</div>;
    }
    const { container } = render(
      <Satellite.Each pod={points$} keyExtractor={(point) => point.id}>
        {(point$) => <Ratio point$={point$} />}
      </Satellite.Each>,
    );
    const readRows = () =>
      Array.from(container.querySelectorAll('.row')).map((row) => row.textContent);

    act(() => scale$.set(32));
    act(() => points$[2].x.set(4));

    expect(readRows()).toEqual(['16', '8', '8']);
  });
});
