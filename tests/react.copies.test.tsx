import React from 'react';
import { isDeepStrictEqual } from 'node:util';
import { afterEach, describe, expect, it } from 'vitest';
import { pod, restorePods } from '../src';
import { POD_NODE } from '../src/handle';
import { Satellite, usePodValue } from '../src/react';
import { act, cleanup, render } from './helpers/reactHarness';

/**
 * React against copies the engine changes in place until a value is handed out.
 * Everything a render was given must stay as it was, and what is on screen must be the
 * state. Each test also counts the pushes that went into the list as it was, so that
 * it is known to have reached that path.
 */
interface Row {
  id: number;
  label: string;
}

const hasTransitions = typeof React.startTransition === 'function';
/**
 * React 18 and later batch an update made outside an event. React 16.8 and 17 render a
 * legacy root at once for it: every push in a timer re-renders the list, which is handed
 * the items, before the next push is made, so no push finds a copy to add to in place.
 * (`startTransition` came with React 18, as did that batching.)
 */
const batchesOutsideEvents = hasTransitions;

async function settle(): Promise<void> {
  for (let turn = 0; turn < 8; turn += 1) {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
  act(() => {});
}

function createWitness() {
  const given: Array<{ value: unknown; clone: unknown; what: string }> = [];
  return {
    see<T>(what: string, value: T): T {
      if (typeof value === 'object' && value !== null) {
        given.push({ value, clone: structuredClone(value), what });
      }
      return value;
    },
    check(): void {
      for (const { value, clone, what } of given) {
        expect(isDeepStrictEqual(value, clone), `${what} changed`).toBe(true);
      }
    },
    count: () => given.length,
  };
}

/** What a pod holds, read without handing it out (a read would let go of the copies). */
function heldValue(pod$: object): unknown {
  return (pod$ as Record<symbol, { currentValue: unknown }>)[POD_NODE].currentValue;
}

/** Pushes `item`, and says whether it went into the list the pod held, as it was. */
function pushedInPlace<Item>(list$: { push(item: Item): number }, item: Item): boolean {
  const listBefore = heldValue(list$);
  list$.push(item);
  return heldValue(list$) === listBefore;
}

describe('React and copies changed in place', () => {
  afterEach(() => {
    cleanup();
    restorePods();
  });

  it.each([false, true])(
    'a list of rows (keyed: %s) shows every push of a loop in a timer, and the items given stay as they were',
    async (isKeyed) => {
      const rows$ = pod<Row[]>([{ id: 0, label: 'row 0' }]);
      const witness = createWitness();
      let pushesInPlace = 0;
      const { container } = render(
        <ul>
          <Satellite.Each
            pod={rows$}
            {...(isKeyed ? { keyExtractor: (row: Row) => witness.see('key item', row).id } : {})}
          >
            {(row$) => <li>{row$.label.get()}</li>}
          </Satellite.Each>
        </ul>,
      );
      for (let round = 1; round <= 5; round += 1) {
        await new Promise<void>((resolve) =>
          setTimeout(() => {
            for (let index = 0; index < 20; index += 1) {
              const id = round * 100 + index;
              if (pushedInPlace(rows$, { id, label: `row ${id}` })) {
                pushesInPlace += 1;
              }
            }
            // and a few field writes into rows already there, in place
            rows$[0].label.set(`row 0 round ${round}`);
            rows$[3].label.set(`row 3 round ${round}`);
            resolve();
          }, 0),
        );
        await settle();
        const labels = Array.from(container.querySelectorAll('li')).map((li) => li.textContent);
        expect(labels).toEqual(rows$.peek().map((row) => row.label));
        witness.check();
      }
      // (The loop did add to one copy in place, where React batches the timer's updates;
      // on React 16.8 and 17 it renders after every push: see `batchesOutsideEvents`)
      if (batchesOutsideEvents) {
        expect(pushesInPlace).toBeGreaterThan(50);
      } else {
        expect(pushesInPlace).toBe(0);
      }
    },
  );

  it('a store whose selector returns the stored list never hands React an array that changes later', async () => {
    const list$ = pod<number[]>([]);
    const witness = createWitness();
    const snapshots: number[][] = [];
    function Reader() {
      const items = witness.see('selection', usePodValue(list$));
      snapshots.push(items);
      return <p>{items.join(',')}</p>;
    }
    const { container } = render(
      <div>
        <Reader />
        <Satellite>{() => <span>{list$.length.get()}</span>}</Satellite>
      </div>,
    );
    for (let round = 0; round < 5; round += 1) {
      await new Promise<void>((resolve) =>
        setTimeout(() => {
          for (let index = 0; index < 10; index += 1) list$.push(round * 10 + index);
          resolve();
        }, 0),
      );
      await settle();
      expect(container.querySelector('p')?.textContent).toBe(list$.peek().join(','));
      expect(container.querySelector('span')?.textContent).toBe(String(list$.peek().length));
      witness.check();
    }
    // Every snapshot React got after a change is another array
    for (let index = 1; index < snapshots.length; index += 1) {
      if (snapshots[index].length !== snapshots[index - 1].length) {
        expect(snapshots[index]).not.toBe(snapshots[index - 1]);
      }
    }
  });

  it('a <Satellite> that reads only the length and the items one by one sees every push', async () => {
    const list$ = pod<number[]>([]);
    const { container } = render(
      <Satellite>
        {() => {
          const parts: number[] = [];
          for (let index = 0; index < list$.length.get(); index += 1) {
            parts.push(list$[index].get());
          }
          return <p>{parts.join(',')}</p>;
        }}
      </Satellite>,
    );
    let pushesInPlace = 0;
    await new Promise<void>((resolve) =>
      setTimeout(() => {
        for (let index = 0; index < 30; index += 1) {
          if (pushedInPlace(list$, index)) {
            pushesInPlace += 1;
          }
        }
        resolve();
      }, 0),
    );
    await settle();
    expect(container.querySelector('p')?.textContent).toBe(list$.peek().join(','));
    expect(pushesInPlace).toBeGreaterThan(20);
  });

  it.runIf(hasTransitions)(
    'writes inside transitions and urgent writes in between end with the rows of the state',
    async () => {
      const rows$ = pod<Row[]>([]);
      const witness = createWitness();
      function Total() {
        const rows = witness.see(
          'selection',
          usePodValue(() => rows$.get()),
        );
        return <b>{rows.length}</b>;
      }
      const { container } = render(
        <div>
          <ul>
            <Satellite.Each pod={rows$} keyExtractor={(row: Row) => row.id}>
              {(row$) => <li>{row$.label.get()}</li>}
            </Satellite.Each>
          </ul>
          <Satellite>{() => <i>{witness.see('render read', rows$.get()).length}</i>}</Satellite>
          <Total />
        </div>,
      );
      let id = 0;
      for (let round = 0; round < 6; round += 1) {
        React.startTransition(() => {
          for (let index = 0; index < 5; index += 1) {
            id += 1;
            rows$.push({ id, label: `t${id}` });
          }
        });
        // urgent writes before React has rendered the transition
        id += 1;
        rows$.push({ id, label: `u${id}` });
        rows$[0].label.set(`first ${round}`);
        await new Promise<void>((resolve) => queueMicrotask(resolve));
        id += 1;
        rows$.push({ id, label: `u${id}` });
        await settle();
        const labels = Array.from(container.querySelectorAll('li')).map((li) => li.textContent);
        expect(labels).toEqual(rows$.peek().map((row) => row.label));
        expect(container.querySelector('i')?.textContent).toBe(String(rows$.peek().length));
        expect(container.querySelector('b')?.textContent).toBe(String(rows$.peek().length));
        witness.check();
      }
    },
  );
});
