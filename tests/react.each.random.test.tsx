import React, { StrictMode } from 'react';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { launchPods, pod, restorePods, type Pod } from '../src';
import { Satellite, usePodValue } from '../src/react';
import { act, cleanup, countSubscribers, render } from './helpers/reactHarness';

// Seeded sequences are seconds of work, and several times that while every gate shares
// the processor (`pnpm gates`): a test's usual time limit is no measure of them
vi.setConfig({ testTimeout: 30_000 });

/**
 * Random sequences of writes to a list on screen, checked after every launch against
 * a plain array: the rows React shows are the model's rows, in the model's order.
 * Every failed expectation names its seed and step, so a failure can be run again.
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
  /**
   * How many rows the list starts with. A few changed rows of a long list are told to
   * render one by one (from about 12 rows a changed row on React 19, about 520 before).
   */
  startLength: number;
  stepCount: number;
  hasKeyExtractor: boolean;
  /** The render function also takes the index, and shows it. */
  showsIndex: boolean;
  /** Every row also reads a pod that is not part of its item. */
  readsOutsidePod: boolean;
  isStrict: boolean;
  /** The rows are those of a computed list worked out from the list that is written to. */
  isComputed?: boolean;
  /** Every step's writes are made by the click handler of a button, as an app makes them. */
  isInClick?: boolean;
  /**
   * Every step's writes are made outside `act()`: in a timer, or inside a transition
   * (where a row told to render waits for the transition, and is caught up with).
   */
  writesIn?: 'timer' | 'transition';
}

const hasTransitions = typeof React.startTransition === 'function';

/** Lets React render what a timer or a transition scheduled. */
async function settle(): Promise<void> {
  for (let turn = 0; turn < 6; turn += 1) {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
}

/** Lets the microtasks of the task run: what React and the list do before the browser may paint. */
async function beforePaint(): Promise<void> {
  for (let turn = 0; turn < 5; turn += 1) {
    await new Promise<void>((resolve) => queueMicrotask(resolve));
  }
}

const VARIANTS: Variant[] = [
  {
    name: 'a short list with a key function',
    seed: 101,
    startLength: 12,
    stepCount: 250,
    hasKeyExtractor: true,
    showsIndex: false,
    readsOutsidePod: false,
    isStrict: false,
  },
  {
    name: 'a short list without a key function',
    seed: 102,
    startLength: 12,
    stepCount: 250,
    hasKeyExtractor: false,
    showsIndex: false,
    readsOutsidePod: false,
    isStrict: false,
  },
  {
    name: 'a short list whose rows show their index',
    seed: 103,
    startLength: 12,
    stepCount: 250,
    hasKeyExtractor: true,
    showsIndex: true,
    readsOutsidePod: false,
    isStrict: false,
  },
  {
    name: 'a short list whose rows read another pod, without a key function',
    seed: 104,
    startLength: 12,
    stepCount: 250,
    hasKeyExtractor: false,
    showsIndex: true,
    readsOutsidePod: true,
    isStrict: false,
  },
  {
    name: 'a short list in <StrictMode>',
    seed: 105,
    startLength: 12,
    stepCount: 250,
    hasKeyExtractor: true,
    showsIndex: false,
    readsOutsidePod: true,
    isStrict: true,
  },
  {
    name: 'a long list with a key function',
    seed: 106,
    startLength: 600,
    stepCount: 70,
    hasKeyExtractor: true,
    showsIndex: false,
    readsOutsidePod: false,
    isStrict: false,
  },
  {
    name: 'a long list without a key function',
    seed: 107,
    startLength: 600,
    stepCount: 70,
    hasKeyExtractor: false,
    showsIndex: false,
    readsOutsidePod: false,
    isStrict: false,
  },
  {
    name: 'a long list whose rows show their index and read another pod',
    seed: 108,
    startLength: 600,
    stepCount: 50,
    hasKeyExtractor: true,
    showsIndex: true,
    readsOutsidePod: true,
    isStrict: false,
  },
  {
    name: 'a long list in <StrictMode>, without a key function',
    seed: 109,
    startLength: 600,
    stepCount: 50,
    hasKeyExtractor: false,
    showsIndex: false,
    readsOutsidePod: false,
    isStrict: true,
  },
  {
    name: 'a computed list with a key function',
    seed: 110,
    startLength: 12,
    stepCount: 250,
    hasKeyExtractor: true,
    showsIndex: false,
    readsOutsidePod: false,
    isStrict: false,
    isComputed: true,
  },
  {
    name: 'a computed list in <StrictMode>, without a key function, whose rows show their index',
    seed: 111,
    startLength: 12,
    stepCount: 250,
    hasKeyExtractor: false,
    showsIndex: true,
    readsOutsidePod: true,
    isStrict: true,
    isComputed: true,
  },
  {
    name: 'a long computed list with a key function',
    seed: 112,
    startLength: 600,
    stepCount: 50,
    hasKeyExtractor: true,
    showsIndex: false,
    readsOutsidePod: false,
    isStrict: false,
    isComputed: true,
  },
  {
    name: 'a long list with a key function, written to in a click',
    seed: 113,
    startLength: 600,
    stepCount: 70,
    hasKeyExtractor: true,
    showsIndex: false,
    readsOutsidePod: false,
    isStrict: false,
    isInClick: true,
  },
  {
    name: 'a long list without a key function whose rows read another pod, written to in a click',
    seed: 114,
    startLength: 600,
    stepCount: 50,
    hasKeyExtractor: false,
    showsIndex: false,
    readsOutsidePod: true,
    isStrict: false,
    isInClick: true,
  },
  {
    name: 'a short list with a key function, written to in a click',
    seed: 115,
    startLength: 12,
    stepCount: 250,
    hasKeyExtractor: true,
    showsIndex: true,
    readsOutsidePod: false,
    isStrict: false,
    isInClick: true,
  },
  {
    name: 'a long list in <StrictMode>, written to in a click',
    seed: 116,
    startLength: 600,
    stepCount: 50,
    hasKeyExtractor: true,
    showsIndex: false,
    readsOutsidePod: true,
    isStrict: true,
    isInClick: true,
  },
  {
    name: 'a long computed list without a key function, written to in a click',
    seed: 117,
    startLength: 600,
    stepCount: 50,
    hasKeyExtractor: false,
    showsIndex: false,
    readsOutsidePod: false,
    isStrict: false,
    isComputed: true,
    isInClick: true,
  },
  {
    name: 'a long list with a key function, written to in a timer',
    seed: 118,
    startLength: 600,
    stepCount: 40,
    hasKeyExtractor: true,
    showsIndex: false,
    readsOutsidePod: false,
    isStrict: false,
    writesIn: 'timer',
  },
  {
    name: 'a long list without a key function whose rows read another pod, written to in a timer',
    seed: 119,
    startLength: 600,
    stepCount: 40,
    hasKeyExtractor: false,
    showsIndex: false,
    readsOutsidePod: true,
    isStrict: false,
    writesIn: 'timer',
  },
  {
    name: 'a long list with a key function, written to in a transition',
    seed: 120,
    startLength: 600,
    stepCount: 40,
    hasKeyExtractor: true,
    showsIndex: false,
    readsOutsidePod: false,
    isStrict: false,
    writesIn: 'transition',
  },
  {
    name: 'a long list without a key function in <StrictMode>, written to in a transition',
    seed: 121,
    startLength: 600,
    stepCount: 30,
    hasKeyExtractor: false,
    showsIndex: false,
    readsOutsidePod: true,
    isStrict: true,
    writesIn: 'transition',
  },
  {
    name: 'a long computed list with a key function, written to in a transition',
    seed: 122,
    startLength: 600,
    stepCount: 30,
    hasKeyExtractor: true,
    showsIndex: false,
    readsOutsidePod: false,
    isStrict: false,
    isComputed: true,
    writesIn: 'transition',
  },
];

const keyOf = (row: Row) => row.id;

describe('<Satellite.Each> under random writes', () => {
  afterEach(() => {
    cleanup();
    restorePods();
  });

  // (React 16.8 and 17 have no transitions)
  const variants = VARIANTS.filter(
    (variant) => variant.writesIn !== 'transition' || hasTransitions,
  );

  it.each(variants)('shows the rows of the model after every launch: $name', async (variant) => {
    const random = createRandom(variant.seed * 7919);
    const actionCounts: Record<string, number> = {};
    const count = (action: string): void => {
      actionCounts[action] = (actionCounts[action] ?? 0) + 1;
    };
    let nextId = 0;
    const buildRow = (): Row => {
      nextId += 1;
      return { id: nextId, label: `row ${nextId}` };
    };

    let model: Row[] = Array.from({ length: variant.startLength }, buildRow);
    let marker = 'a';
    const rows$ = pod<Row[]>(structuredClone(model));
    const marker$ = pod(marker);
    // Another array at every change, holding the very items of the list: what a filter gives
    const computedRows$ = pod(() => rows$.get().slice());
    const shownRows$ = (variant.isComputed ? computedRows$ : rows$) as Pod<Row[]>;

    const textOf = (row: Row, index: number): string =>
      `${variant.showsIndex ? `${index}: ` : ''}${row.id} ${row.label}${variant.readsOutsidePod ? ` ${marker}` : ''}`;

    /** How often the row of each item rendered during the step under way, by the item's id. */
    const rowRenders = new Map<number, number>();
    const countRender = (id: number): void => {
      rowRenders.set(id, (rowRenders.get(id) ?? 0) + 1);
    };

    function renderRow(row$: Pod<Row>) {
      countRender(row$.id.peek());
      return (
        <li data-id={row$.id.get()}>
          {row$.id.get()} {row$.label.get()}
          {variant.readsOutsidePod ? ` ${marker$.get()}` : ''}
        </li>
      );
    }
    function renderRowWithIndex(row$: Pod<Row>, index: number) {
      countRender(row$.id.peek());
      return (
        <li data-id={row$.id.get()}>
          {index}: {row$.id.get()} {row$.label.get()}
          {variant.readsOutsidePod ? ` ${marker$.get()}` : ''}
        </li>
      );
    }
    function RowCount() {
      return <p>{usePodValue(rows$.length)}</p>;
    }
    let writeInClick: () => void = () => undefined;
    const list = (
      <div>
        <button onClick={() => writeInClick()}>write</button>
        <RowCount />
        <ul>
          <Satellite.Each
            pod={shownRows$}
            keyExtractor={variant.hasKeyExtractor ? keyOf : undefined}
          >
            {variant.showsIndex ? renderRowWithIndex : renderRow}
          </Satellite.Each>
        </ul>
      </div>
    );
    const { container, unmount } = render(
      variant.isStrict ? <StrictMode>{list}</StrictMode> : list,
    );

    const readElements = (): HTMLLIElement[] => Array.from(container.querySelectorAll('li'));
    const readElementsById = (): Map<string, HTMLLIElement> =>
      new Map(readElements().map((element) => [element.dataset.id as string, element]));

    /** The write resized the list on its way, so every item's pod followed its item. */
    let followsItems = false;

    /** One random write, made on the pods and on the model. */
    function writeSomething(): void {
      const action = random(18);
      const rowCount = model.length;
      const current = rows$.peek();

      if (action <= 2 && rowCount > 0) {
        count('one label');
        const position = random(rowCount);
        const label = `label ${random(1000)}`;
        rows$[position].label.set(label);
        model = model.map((row, index) => (index === position ? { ...row, label } : row));
      } else if (action === 3 && rowCount > 0) {
        count('many labels');
        // Every third to tenth row: in a long list this is too many to dispatch to one by one
        const every = 3 + random(8);
        launchPods(() => {
          for (let position = 0; position < rowCount; position += every) {
            rows$[position].label.set((label) => `${label}!`);
          }
        });
        model = model.map((row, index) =>
          index % every === 0 ? { ...row, label: `${row.label}!` } : row,
        );
      } else if (action === 4 && rowCount > 1) {
        count('swap');
        const first = random(rowCount);
        const second = (first + 1 + random(rowCount - 1)) % rowCount;
        const swap = <Item,>(items: Item[]): Item[] => {
          const swapped = items.slice();
          swapped[first] = items[second];
          swapped[second] = items[first];
          return swapped;
        };
        rows$.set(swap(current));
        model = swap(model);
      } else if (action === 5 && rowCount > 0) {
        count('remove');
        const removedId = model[random(rowCount)].id;
        rows$.remove((row) => row.id === removedId);
        model = model.filter((row) => row.id !== removedId);
      } else if (action === 6) {
        count('push');
        const added = Array.from({ length: 1 + random(3) }, buildRow);
        rows$.push(...added);
        model = model.concat(structuredClone(added));
      } else if (action === 7) {
        count('insert');
        const position = random(rowCount + 1);
        const row = buildRow();
        rows$.set([...current.slice(0, position), row, ...current.slice(position)]);
        model = [...model.slice(0, position), { ...row }, ...model.slice(position)];
      } else if (action === 8) {
        count('reverse');
        rows$.set(current.slice().reverse());
        model = model.slice().reverse();
      } else if (action === 9 && rowCount > 0) {
        count('filter');
        const modulus = 2 + random(9);
        rows$.set(current.filter((row) => row.id % modulus !== 0));
        model = model.filter((row) => row.id % modulus !== 0);
      } else if (action === 10 && rowCount > 0) {
        count('one row replaced');
        const position = random(rowCount);
        const row = buildRow();
        rows$[position].set(row);
        model = model.map((modelRow, index) => (index === position ? { ...row } : modelRow));
      } else if (action === 11 && random(3) === 0) {
        count('every row replaced');
        const rows = Array.from({ length: Math.max(0, rowCount + random(5) - 2) }, buildRow);
        rows$.set(rows);
        model = structuredClone(rows);
      } else if (action === 12 && rowCount > 0) {
        count('same rows as new objects');
        // What a second fetch of the same list gives: the ids of before, other objects
        const label = `fetched ${random(1000)}`;
        const position = random(rowCount);
        rows$.set(
          current.map((row, index) => (index === position ? { ...row, label } : { ...row })),
        );
        model = model.map((row, index) => (index === position ? { ...row, label } : row));
      } else if (action === 13 && random(4) === 0) {
        count('clear');
        rows$.set([]);
        model = [];
      } else if (action === 14 && rowCount === 0) {
        count('fill');
        const rows = Array.from({ length: variant.startLength }, buildRow);
        rows$.set(rows);
        model = structuredClone(rows);
      } else if (action === 15) {
        count('outside pod');
        marker = `m${random(1000)}`;
        marker$.set(marker);
      } else if (action === 16 && rowCount > 0) {
        count('one out, one in');
        // What a capped feed does: the list ends as long as it was, and every row
        // after the removed one has moved up
        const removedId = model[random(rowCount)].id;
        const row = buildRow();
        launchPods(() => {
          rows$.remove((candidate) => candidate.id === removedId);
          rows$.push(row);
        });
        model = model.filter((candidate) => candidate.id !== removedId).concat({ ...row });
        followsItems = true;
      } else if (action === 17 && rowCount > 0) {
        count('one in at the front, the last out');
        const row = buildRow();
        launchPods(() => {
          rows$.set([row, ...rows$.peek()]);
          rows$.set(rows$.peek().slice(0, -1));
        });
        model = [{ ...row }, ...model.slice(0, -1)];
        followsItems = true;
      }
    }

    for (let step = 0; step < variant.stepCount; step += 1) {
      const where = `seed ${variant.seed} step ${step}`;
      const elementsBefore = readElementsById();
      const idsBefore = new Set(model.map((row) => String(row.id)));
      const itemsBefore = rows$.peek();
      const markerBefore = marker;
      rowRenders.clear();
      followsItems = false;
      let wasOneWrite = false;

      const writeCount = 1 + random(3);
      wasOneWrite = writeCount === 1;
      const writeAll = () => {
        if (writeCount === 1) {
          writeSomething();
        } else {
          launchPods(() => {
            for (let write = 0; write < writeCount; write += 1) {
              writeSomething();
            }
          });
        }
      };
      if (variant.writesIn === undefined) {
        act(() => {
          if (variant.isInClick) {
            writeInClick = writeAll;
            (container.querySelector('button') as HTMLButtonElement).click();
          } else {
            writeAll();
          }
        });
      } else {
        const environment = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
        environment.IS_REACT_ACT_ENVIRONMENT = false;
        try {
          if (variant.writesIn === 'timer') {
            setTimeout(writeAll, 0);
          } else {
            React.startTransition(writeAll);
            // Every row shows the model before anything is painted, with the readers of
            // the pods (a store renders at once, whatever the transition)
            await beforePaint();
            expect(
              readElements().map((element) => element.textContent),
              `${where}: before the transition's own render`,
            ).toEqual(model.map(textOf));
            expect(container.querySelector('p')?.textContent, `${where}: the row count`).toBe(
              String(model.length),
            );
          }
          await settle();
        } finally {
          environment.IS_REACT_ACT_ENVIRONMENT = true;
        }
      }
      if ((variant.isInClick || variant.writesIn === 'timer') && !variant.isStrict) {
        // A row renders once for a click or a timer, however it was told to
        for (const [id, count] of rowRenders) {
          expect(count, `${where}: renders of row ${id}`).toBeLessThanOrEqual(1);
        }
      }
      if (variant.writesIn === 'transition' && !variant.isStrict) {
        // At most once more with the transition, never left out
        for (const [id, count] of rowRenders) {
          expect(count, `${where}: renders of row ${id}`).toBeLessThanOrEqual(2);
        }
      }

      const elements = readElements();
      expect(
        elements.map((element) => element.textContent),
        where,
      ).toEqual(model.map(textOf));
      expect(container.querySelector('p')?.textContent, `${where}: the row count`).toBe(
        String(model.length),
      );
      expect(rows$.peek(), where).toEqual(model);

      if (wasOneWrite && !variant.showsIndex && marker === markerBefore) {
        // A row whose item is the very object it was does not render again: not where
        // it stayed in place, and not where rows around it came or went (its pod
        // follows it then). Only a write that keeps the list's length and moves the
        // item (a swap, a reverse) gives its place, and so its row, to another item.
        const itemsAfter = rows$.peek();
        const positionBefore = new Map(itemsBefore.map((item, index) => [item, index]));
        const hasResized = itemsBefore.length !== itemsAfter.length;
        itemsAfter.forEach((item, index) => {
          const previousIndex = positionBefore.get(item);
          if (
            previousIndex !== undefined &&
            (hasResized || followsItems || previousIndex === index)
          ) {
            expect(rowRenders.get(item.id) ?? 0, `${where}: renders of row ${item.id}`).toBe(0);
          }
        });
      }

      if (variant.hasKeyExtractor) {
        // A row whose key stayed in the list is the element it was: React moved it, at most
        for (const element of elements) {
          const id = element.dataset.id as string;
          if (idsBefore.has(id)) {
            expect(element === elementsBefore.get(id), `${where}: the element of row ${id}`).toBe(
              true,
            );
          }
        }
      }
    }

    // Every kind of write took part
    for (const action of [
      'one label',
      'many labels',
      'swap',
      'remove',
      'push',
      'insert',
      'reverse',
      'filter',
      'one row replaced',
      'same rows as new objects',
      'outside pod',
    ]) {
      expect(actionCounts[action] ?? 0, `"${action}" writes`).toBeGreaterThan(0);
    }

    // Unmounted, the list leaves no subscriber behind: not on the list, not on an item, not outside
    const lastItemPods = model.map((_row, index) => rows$[index]);
    unmount();
    expect(countSubscribers(rows$)).toBe(0);
    expect(countSubscribers(computedRows$)).toBe(0);
    expect(countSubscribers(rows$.length)).toBe(0);
    expect(countSubscribers(marker$)).toBe(0);
    for (const itemPod of lastItemPods) {
      expect(countSubscribers(itemPod)).toBe(0);
    }
  });
});
