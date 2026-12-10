import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { pod, restorePods, type ReadonlyPod } from '../src';
import { Satellite } from '../src/react';
import { act, cleanup, render } from './helpers/reactHarness';

/**
 * A swap of two rows far apart in a long list (the benchmark's "swap rows": rows 2
 * and 999 of 1,000) is the work React must do and nothing more: one commit, the two
 * rows whose items changed place render once each, and no other row renders. With a
 * key function React then moves the rows' DOM nodes; without one the rows stay where
 * they are and show the other item. (React 16.8 to 18 render the unkeyed rows from
 * the list's commit, a second commit; React 19 renders them in the first, see
 * `RowList.run`.)
 */

interface Row {
  id: number;
  label: string;
}

const ROW_COUNT = 1000;
const FIRST = 1;
const SECOND = ROW_COUNT - 2;

/** React 19 and later render the sync, continuous and default lanes in one pass. */
const hasOneUrgentPass = typeof (React as { use?: unknown }).use === 'function';
/** React 16.8 exports the Profiler as `unstable_Profiler` (stable from 16.9 on). */
const Profiler =
  React.Profiler ??
  (React as unknown as { unstable_Profiler: typeof React.Profiler }).unstable_Profiler;

function createRows(): Row[] {
  return Array.from({ length: ROW_COUNT }, (_, index) => ({
    id: index + 1,
    label: `row ${index + 1}`,
  }));
}

function swap(rows$: { peek(): Row[]; set(rows: Row[]): void }): void {
  const rows = rows$.peek().slice();
  const first = rows[FIRST] as Row;
  rows[FIRST] = rows[SECOND] as Row;
  rows[SECOND] = first;
  rows$.set(rows);
}

function mountRows(isKeyed: boolean) {
  const rows$ = pod(createRows());
  const renders = new Map<number, number>();
  let commits = 0;
  function renderRow(row$: ReadonlyPod<Row>) {
    const row = row$.get();
    renders.set(row.id, (renders.get(row.id) ?? 0) + 1);
    return <li data-id={row.id}>{row.label}</li>;
  }
  const list = isKeyed ? (
    <Satellite.Each pod={rows$} keyExtractor={(row: Row) => row.id}>
      {renderRow}
    </Satellite.Each>
  ) : (
    <Satellite.Each pod={rows$}>{renderRow}</Satellite.Each>
  );
  const result = render(
    <Profiler
      id="rows"
      onRender={() => {
        commits += 1;
      }}
    >
      <ul>{list}</ul>
    </Profiler>,
  );
  return {
    rows$,
    readIds: () =>
      Array.from(result.container.querySelectorAll('li'), (row) => Number(row.dataset.id)),
    startCounting() {
      renders.clear();
      commits = 0;
    },
    counts: () => ({ commits, rowRenders: Object.fromEntries(renders) }),
  };
}

describe('<Satellite.Each>: swapping two rows of a long list', () => {
  afterEach(() => {
    cleanup();
    restorePods();
  });

  it('with a key function, commits once and renders the two moved rows once each', () => {
    const list = mountRows(true);
    // (Back and forth first, as the benchmark warms up: the rows have rendered again since)
    act(() => swap(list.rows$));
    act(() => swap(list.rows$));
    list.startCounting();

    act(() => swap(list.rows$));

    const ids = list.readIds();
    expect([ids[FIRST], ids[SECOND], ids.length]).toEqual([SECOND + 1, FIRST + 1, ROW_COUNT]);
    expect(list.counts()).toEqual({
      commits: 1,
      rowRenders: { [FIRST + 1]: 1, [SECOND + 1]: 1 },
    });
  });

  it('without a key function, renders the two rows once each, in place', () => {
    const list = mountRows(false);
    act(() => swap(list.rows$));
    act(() => swap(list.rows$));
    list.startCounting();

    act(() => swap(list.rows$));

    const ids = list.readIds();
    expect([ids[FIRST], ids[SECOND], ids.length]).toEqual([SECOND + 1, FIRST + 1, ROW_COUNT]);
    expect(list.counts()).toEqual({
      commits: hasOneUrgentPass ? 1 : 2,
      rowRenders: { [FIRST + 1]: 1, [SECOND + 1]: 1 },
    });
  });
});
