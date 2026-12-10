import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { launchPods, pod, restorePods, type Pod } from '../src';
import { Satellite } from '../src/react';
import { act, cleanup, countSubscribers, render } from './helpers/reactHarness';

/**
 * Random sequences of writes to lists with empty slots (a page of results that arrives
 * in pieces), and to a list component that is switched from one list to another,
 * checked after every step against a plain array. Every failed expectation names its
 * seed and step.
 */

/** A small deterministic generator: `random(limit)` is a whole number from 0 up to `limit - 1`. */
function createRandom(seed: number): (limit: number) => number {
  let state = seed;
  return (limit) => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) % limit;
  };
}

interface Row {
  id: number;
  label: string;
}

interface Variant {
  name: string;
  seed: number;
  startLength: number;
  stepCount: number;
  hasKeyExtractor: boolean;
  showsIndex: boolean;
  isComputed: boolean;
}

const VARIANTS: Variant[] = [
  {
    name: 'a short list with a key function',
    seed: 201,
    startLength: 12,
    stepCount: 300,
    hasKeyExtractor: true,
    showsIndex: false,
    isComputed: false,
  },
  {
    name: 'a short list without a key function',
    seed: 202,
    startLength: 12,
    stepCount: 300,
    hasKeyExtractor: false,
    showsIndex: false,
    isComputed: false,
  },
  {
    name: 'a short list whose rows show their index',
    seed: 203,
    startLength: 12,
    stepCount: 300,
    hasKeyExtractor: false,
    showsIndex: true,
    isComputed: false,
  },
  {
    name: 'a long list without a key function',
    seed: 204,
    startLength: 600,
    stepCount: 60,
    hasKeyExtractor: false,
    showsIndex: false,
    isComputed: false,
  },
  {
    name: 'a long list with a key function',
    seed: 205,
    startLength: 600,
    stepCount: 60,
    hasKeyExtractor: true,
    showsIndex: false,
    isComputed: false,
  },
  {
    name: 'a computed list without a key function',
    seed: 206,
    startLength: 12,
    stepCount: 300,
    hasKeyExtractor: false,
    showsIndex: true,
    isComputed: true,
  },
];

const keyOf = (row: Row) => row.id;

/** A list as it is, with its empty slots written out. */
const withSlots = (items: unknown[]): unknown[] =>
  Array.from(items, (item, index) => (index in items ? item : 'empty slot'));

/** The items of a list that has empty slots, without them: what its rows show. */
const itemsOf = <Item,>(items: Item[]): Array<[Item, number]> =>
  items.flatMap((item, index) => [[item, index] as [Item, number]]);

describe('<Satellite.Each> over a list with empty slots, under random writes', () => {
  afterEach(() => {
    cleanup();
    restorePods();
  });

  it.each(VARIANTS)('shows a row for each item of the model after every step: $name', (variant) => {
    const random = createRandom(variant.seed * 7919);
    let nextId = 0;
    const buildRow = (): Row => {
      nextId += 1;
      return { id: nextId, label: `row ${nextId}` };
    };
    /** A list of `length` slots, of which about a third are empty. */
    const buildPage = (length: number): Row[] => {
      const page = new Array<Row>(length);
      for (let index = 0; index < length; index += 1) {
        if (random(3) !== 0) {
          page[index] = buildRow();
        }
      }
      return page;
    };

    let model = buildPage(variant.startLength);
    const rows$ = pod<Row[]>(model.slice());
    const computedRows$ = pod(() => rows$.get().slice());
    const shownRows$ = (variant.isComputed ? computedRows$ : rows$) as Pod<Row[]>;
    const textOf = ([row, index]: [Row, number]): string =>
      `${variant.showsIndex ? `${index}: ` : ''}${row.id} ${row.label}`;

    const { container, unmount } = render(
      <ul>
        <Satellite.Each pod={shownRows$} keyExtractor={variant.hasKeyExtractor ? keyOf : undefined}>
          {variant.showsIndex
            ? (row$: Pod<Row>, index: number) => (
                <li>
                  {index}: {row$.id.get()} {row$.label.get()}
                </li>
              )
            : (row$: Pod<Row>) => (
                <li>
                  {row$.id.get()} {row$.label.get()}
                </li>
              )}
        </Satellite.Each>
      </ul>,
    );

    function writeSomething(): void {
      const action = random(8);
      const length = model.length;
      const position = random(Math.max(length, 1));
      if (action === 0 && position in model) {
        // A label inside an item
        const label = `label ${random(1000)}`;
        rows$[position].label.set(label);
        model = model.slice();
        model[position] = { ...model[position], label };
      } else if (action === 1 && length > 0) {
        // A slot is filled, or an item replaced
        const row = buildRow();
        rows$[position].set(row);
        model = model.slice();
        model[position] = { ...row };
      } else if (action === 2 && length > 0) {
        // A slot is emptied
        const emptied = rows$.peek().slice();
        delete emptied[position];
        rows$.set(emptied);
        model = model.slice();
        delete model[position];
      } else if (action === 3) {
        const added = buildRow();
        rows$.push(added);
        model = model.concat({ ...added });
      } else if (action === 4 && random(3) === 0) {
        // Another page, of another length
        const page = buildPage(Math.max(0, length + random(5) - 2));
        rows$.set(page.slice());
        model = page;
      } else if (action === 5) {
        // The list grows by empty slots, as `length` does
        const longer = rows$.peek().slice();
        longer.length += 1 + random(2);
        rows$.set(longer);
        model = model.slice();
        model.length = longer.length;
      } else if (action === 6 && length > 1) {
        const swapped = rows$.peek().slice().reverse();
        rows$.set(swapped);
        model = model.slice().reverse();
      } else if (action === 7 && length > 0) {
        // An item is taken out, and the slots after it move down
        const removedPosition = random(length);
        const without = <Item,>(items: Item[]): Item[] => {
          const kept = items.slice(0, removedPosition);
          items.forEach((item, index) => {
            if (index > removedPosition) {
              kept[index - 1] = item;
            }
          });
          kept.length = items.length - 1;
          return kept;
        };
        rows$.set(without(rows$.peek()));
        model = without(model);
      }
    }

    for (let step = 0; step < variant.stepCount; step += 1) {
      const where = `seed ${variant.seed} step ${step}`;
      act(() => {
        if (random(3) === 0) {
          launchPods(() => {
            writeSomething();
            writeSomething();
          });
        } else {
          writeSomething();
        }
      });
      expect(withSlots(rows$.peek()), `${where}: the list`).toEqual(withSlots(model));
      const shown = Array.from(container.querySelectorAll('li')).map((row) => row.textContent);
      expect(shown, where).toEqual(itemsOf(model).map(textOf));
    }

    unmount();
    expect(countSubscribers(rows$)).toBe(0);
    expect(countSubscribers(computedRows$)).toBe(0);
  });
});

describe('<Satellite.Each> switched between lists, under random writes', () => {
  afterEach(() => {
    cleanup();
    restorePods();
  });

  for (const hasKeyExtractor of [true, false]) {
    it(`shows the rows of the list it was last given${hasKeyExtractor ? ', keyed' : ''}`, () => {
      const random = createRandom(hasKeyExtractor ? 301 : 302);
      let nextId = 0;
      const buildRow = (): Row => {
        nextId += 1;
        return { id: nextId, label: `row ${nextId}` };
      };
      const lists = [pod<Row[]>([buildRow(), buildRow()]), pod<Row[]>([buildRow()])];
      const computedList$ = pod(() => lists[0].get().filter((row) => row.id % 2 === 1));
      const sources: Array<Pod<Row[]>> = [...lists, computedList$ as Pod<Row[]>];
      const view = (source: number) => (
        <ul>
          <Satellite.Each pod={sources[source]} keyExtractor={hasKeyExtractor ? keyOf : undefined}>
            {(row$) => <li>{row$.label.get()}</li>}
          </Satellite.Each>
        </ul>
      );
      let shownSource = 0;
      const { container, rerender, unmount } = render(view(shownSource));

      for (let step = 0; step < 200; step += 1) {
        const where = `step ${step}`;
        const action = random(4);
        if (action === 0) {
          shownSource = random(sources.length);
          rerender(view(shownSource));
        } else {
          const list$ = lists[random(lists.length)];
          act(() => {
            if (action === 1) {
              list$.push(buildRow());
            } else if (action === 2 && list$.peek().length > 0) {
              list$[random(list$.peek().length)].label.set(`label ${random(1000)}`);
            } else {
              list$.remove((_row, index) => index === 0);
            }
          });
        }
        const shown = Array.from(container.querySelectorAll('li')).map((row) => row.textContent);
        expect(shown, where).toEqual(sources[shownSource].peek().map((row) => row.label));
      }

      unmount();
      for (const list$ of lists) {
        expect(countSubscribers(list$)).toBe(0);
      }
      expect(countSubscribers(computedList$)).toBe(0);
    });
  }
});
