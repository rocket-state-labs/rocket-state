import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { pod, restorePods, type Pod } from '../src';
import { getPodNode } from '../src/handle';
import { Satellite, usePodValue } from '../src/react';
import { act, cleanup, render } from './helpers/reactHarness';

/**
 * A position asked for while its list holds `null` has its node among the list's
 * names, keyed by the position's string ("3"), and keeps it there when a list comes
 * back: it is adopted (a number, among the item nodes) only at the list's first
 * resize. `<Satellite.Each>` makes that node the row's, and looks rows up by it
 * (`RowList.run`, `RowWaker`, the look in a microtask, `rebuildRowsInLine`): the
 * string must index the same row the number does.
 */

interface Row {
  id: number;
  label: string;
}

const makeRows = (count: number, firstId: number): Row[] =>
  Array.from({ length: count }, (_, index) => ({
    id: firstId + index,
    label: `row ${firstId + index}`,
  }));

const readTexts = (container: HTMLElement): Array<string | null> =>
  Array.from(container.querySelectorAll('li')).map((element) => element.textContent);

describe('<Satellite.Each>: a position asked for while its list held null', () => {
  afterEach(() => {
    cleanup();
    restorePods();
  });

  for (const length of [5, 600]) {
    for (const isKeyed of [false, true]) {
      it(`renders, writes and follows its item: ${length} rows, ${isKeyed ? 'keyed' : 'unkeyed'}`, () => {
        const list$ = pod<Row[] | null>(makeRows(length, 1));
        const rows$ = list$ as Pod<Row[]>;
        function ThirdLabel() {
          // Asks for position 3 on every render, also while the list is `null`
          return <p>{String(usePodValue(rows$[3].label))}</p>;
        }
        const { container } = render(
          <div>
            <ThirdLabel />
            <ul>
              <Satellite.Each pod={rows$} keyExtractor={isKeyed ? (row: Row) => row.id : undefined}>
                {(row$) => <li>{row$.label.get()}</li>}
              </Satellite.Each>
            </ul>
          </div>,
        );

        act(() => list$.set(null));
        expect(readTexts(container)).toEqual([]);
        act(() => list$.set(makeRows(length, 101)));
        const third$ = rows$[3];
        // The case itself: the node of position 3 is still among the names
        expect(getPodNode(third$).keyInParent).toBe('3');
        expect(readTexts(container)).toEqual(makeRows(length, 101).map((row) => row.label));

        act(() => rows$[3].label.set('third'));
        expect(readTexts(container)[3]).toBe('third');
        expect(container.querySelector('p')?.textContent).toBe('third');

        // A row before it leaves: the list resizes, the node is adopted, and the pod
        // follows its item to position 2
        act(() => rows$.remove((row) => row.id === 102));
        expect(getPodNode(third$).keyInParent).toBe(2);
        expect(rows$[2]).toBe(third$);
        expect(third$.label.get()).toBe('third');
        const expected = makeRows(length, 101)
          .filter((row) => row.id !== 102)
          .map((row) => (row.id === 104 ? 'third' : row.label));
        expect(readTexts(container)).toEqual(expected);

        act(() => third$.label.set('followed'));
        expect(readTexts(container)[2]).toBe('followed');
      });
    }
  }
});
