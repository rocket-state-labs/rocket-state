import React from 'react';
import { describe, it, expect, afterEach } from 'vitest';
import { launchPods, pod, restorePods } from '../src';
import { Satellite } from '../src/react';
import { act, cleanup, render } from './helpers/reactHarness';

interface Entry {
  id: number;
  label: string;
}

const createEntries = (count: number): Entry[] =>
  Array.from({ length: count }, (_, id) => ({ id, label: `entry ${id}` }));

const keyOf = (entry: Entry) => entry.id;

function readTexts(container: HTMLElement): Array<string | null> {
  return Array.from(container.querySelectorAll('li')).map((item) => item.textContent);
}

/**
 * One launch can take a row away and add another: the list ends as long as it was,
 * and every row after the removed one is another item's. (A list of 512 rows or more
 * with a few changed rows is the case that hands React back the rows it has.)
 */
describe('<Satellite.Each> when a launch removes as many rows as it adds', () => {
  afterEach(() => {
    cleanup();
    restorePods();
  });

  describe.each([6, 511, 512, 1000])('a list of %i rows without a keyExtractor', (rowCount) => {
    it('shows the new rows after the oldest is removed and a new one pushed', () => {
      const feed$ = pod(createEntries(rowCount));
      const { container } = render(
        <ul>
          <Satellite.Each pod={feed$}>{(entry$) => <li>{entry$.label.get()}</li>}</Satellite.Each>
        </ul>,
      );

      act(() =>
        launchPods(() => {
          feed$.remove((entry) => entry.id === 0);
          feed$.push({ id: rowCount, label: 'newest' });
        }),
      );

      expect(readTexts(container)).toEqual(feed$.peek().map((entry) => entry.label));
      expect(readTexts(container)[0]).toBe('entry 1');
      expect(readTexts(container)[rowCount - 1]).toBe('newest');
    });

    it('shows a later change to an item', () => {
      const feed$ = pod(createEntries(rowCount));
      const { container } = render(
        <ul>
          <Satellite.Each pod={feed$}>{(entry$) => <li>{entry$.label.get()}</li>}</Satellite.Each>
        </ul>,
      );
      act(() =>
        launchPods(() => {
          feed$.set([{ id: -1, label: 'first' }, ...feed$.peek()]);
          feed$.set(feed$.peek().slice(0, -1));
        }),
      );

      act(() => feed$[0].label.set('edited first'));
      act(() => feed$[rowCount - 1].label.set('edited last'));

      expect(readTexts(container)).toEqual(feed$.peek().map((entry) => entry.label));
      expect(readTexts(container)[0]).toBe('edited first');
      expect(readTexts(container)[rowCount - 1]).toBe('edited last');
    });

    it('renders only the row that was added', () => {
      const renders: number[] = [];
      const feed$ = pod(createEntries(rowCount));
      render(
        <ul>
          <Satellite.Each pod={feed$}>
            {(entry$) => {
              renders.push(entry$.id.peek());
              return <li>{entry$.label.get()}</li>;
            }}
          </Satellite.Each>
        </ul>,
      );
      renders.length = 0;

      act(() =>
        launchPods(() => {
          feed$.remove((entry) => entry.id === 1);
          feed$.push({ id: rowCount, label: 'newest' });
        }),
      );

      expect(renders).toEqual([rowCount]);
    });
  });

  describe.each([6, 1000])('a list of %i rows with a keyExtractor', (rowCount) => {
    it('renders only the new row when one is put in front and the last is dropped', () => {
      const renders: number[] = [];
      const feed$ = pod(createEntries(rowCount));
      const { container } = render(
        <ul>
          <Satellite.Each pod={feed$} keyExtractor={keyOf}>
            {(entry$) => {
              renders.push(entry$.id.peek());
              return <li>{entry$.label.get()}</li>;
            }}
          </Satellite.Each>
        </ul>,
      );
      const elementsBefore = Array.from(container.querySelectorAll('li'));
      renders.length = 0;

      act(() =>
        launchPods(() => {
          feed$.set([{ id: -1, label: 'first' }, ...feed$.peek()]);
          feed$.set(feed$.peek().slice(0, -1));
        }),
      );

      expect(renders).toEqual([-1]);
      expect(readTexts(container)).toEqual(feed$.peek().map((entry) => entry.label));
      // The rows that stayed are the elements they were, one place further down
      const elementsAfter = Array.from(container.querySelectorAll('li'));
      expect(elementsAfter[1]).toBe(elementsBefore[0]);
      expect(elementsAfter[rowCount - 1]).toBe(elementsBefore[rowCount - 2]);
    });
  });

  describe('a computed list that comes out as long as it was', () => {
    it('renders only the row of the item that came in', () => {
      const renders: number[] = [];
      const entries$ = pod(createEntries(8));
      const hiddenIds$ = pod<number[]>([1, 3, 5, 7]);
      const visible$ = pod(() => {
        const hiddenIds = hiddenIds$.get();
        return entries$.get().filter((entry) => !hiddenIds.includes(entry.id));
      });
      const { container } = render(
        <ul>
          <Satellite.Each pod={visible$}>
            {(entry$) => {
              renders.push(entry$.id.peek());
              return <li>{entry$.label.get()}</li>;
            }}
          </Satellite.Each>
        </ul>,
      );
      expect(readTexts(container)).toEqual(['entry 0', 'entry 2', 'entry 4', 'entry 6']);
      renders.length = 0;

      // 2 goes and 5 comes: the list is as long as it was, and 4 is one place up
      act(() => hiddenIds$.set([1, 2, 3, 7]));

      expect(readTexts(container)).toEqual(['entry 0', 'entry 4', 'entry 5', 'entry 6']);
      expect(renders).toEqual([5]);
    });

    it('updates a row in place when its item is replaced where it was', () => {
      const entries$ = pod(createEntries(4));
      const upperCased$ = pod(() =>
        entries$.get().map((entry) => (entry.id === 2 ? { ...entry, label: 'ENTRY 2' } : entry)),
      );
      const { container } = render(
        <ul>
          <Satellite.Each pod={upperCased$}>
            {(entry$) => <li>{entry$.label.get()}</li>}
          </Satellite.Each>
        </ul>,
      );
      const elementsBefore = Array.from(container.querySelectorAll('li'));

      // The computed list builds a new object for entry 2 every time it runs
      act(() => entries$[0].label.set('edited'));

      expect(readTexts(container)).toEqual(['edited', 'entry 1', 'ENTRY 2', 'entry 3']);
      expect(Array.from(container.querySelectorAll('li'))).toEqual(elementsBefore);
    });

    it('keeps rows by position when every item stays and the order changes', () => {
      const entries$ = pod(createEntries(4));
      const isReversed$ = pod(false);
      const ordered$ = pod(() =>
        isReversed$.get() ? entries$.get().slice().reverse() : entries$.get(),
      );
      const { container } = render(
        <ul>
          <Satellite.Each pod={ordered$}>
            {(entry$) => <li>{entry$.label.get()}</li>}
          </Satellite.Each>
        </ul>,
      );
      const elementsBefore = Array.from(container.querySelectorAll('li'));

      act(() => isReversed$.set(true));

      expect(readTexts(container)).toEqual(['entry 3', 'entry 2', 'entry 1', 'entry 0']);
      expect(Array.from(container.querySelectorAll('li'))).toEqual(elementsBefore);
    });

    it('is brought up to date the same way by a render that finds it unwatched', () => {
      const entries$ = pod(createEntries(8));
      const hiddenIds$ = pod<number[]>([1, 3, 5, 7]);
      const visible$ = pod(() => {
        const hiddenIds = hiddenIds$.get();
        return entries$.get().filter((entry) => !hiddenIds.includes(entry.id));
      });
      const list = (
        <ul>
          <Satellite.Each pod={visible$}>
            {(entry$) => <li>{entry$.label.get()}</li>}
          </Satellite.Each>
        </ul>
      );
      const first = render(list);
      first.unmount();
      hiddenIds$.set([1, 2, 3, 7]);

      const { container } = render(list);

      expect(readTexts(container)).toEqual(['entry 0', 'entry 4', 'entry 5', 'entry 6']);
    });
  });
});
