import { afterEach, describe, expect, it } from 'vitest';
import { launchPods, pod, refPod, restorePods, satellite, type Pod, type RefPod } from '../src';

/**
 * A ref pod is a pod with other handles: its nodes are `PodNode`s, written by the same
 * code, and moved with their items by the same `moveNodesWithItems`. So the same random
 * writes are made to a plain pod and to a ref pod, side by side, and every item pod held
 * on the way must read the same in both: the ref pod's item pods follow their items as
 * the plain pod's do. A satellite that reads the ref pod by position must never run
 * again, and nothing may ever give one of its pods a `get`.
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

type Rows = Row[] | null;

function runSequence(seed: number, stepCount: number): void {
  const random = createRandom(seed);
  const firstRows: Rows = [
    { id: 1, label: 'a' },
    { id: 2, label: 'b' },
    { id: 3, label: 'c' },
  ];
  const plain$ = pod<Rows>(firstRows);
  const ref$ = refPod<Rows>(firstRows);
  const held: Array<[Pod<Row | undefined>, RefPod<Row | undefined>]> = [];
  let nextId = 4;
  let positionalRuns = 0;
  const readPosition = random(4);
  satellite(() => {
    positionalRuns += 1;
    ref$[0].peek();
    ref$[readPosition].label.peek();
    ref$.length.peek();
  });
  // (The same pods asked of the plain pod: both trees then have the same nodes)
  plain$[0].peek();
  plain$[readPosition].label.peek();
  plain$.length.peek();

  /**
   * Makes the same write to both pods. A new list is made from each pod's own: the two
   * hold the same rows only until a row is written, which each pod copies for itself.
   */
  function writeBoth(write: (rows$: Pod<Rows> | RefPod<Rows>, rows: Rows) => void): void {
    write(plain$, plain$.peek());
    write(ref$, ref$.peek());
  }

  function newRow(): Row {
    nextId += 1;
    return { id: nextId, label: String.fromCharCode(97 + random(26)) };
  }

  function writeSomething(): void {
    const rows = plain$.peek();
    const length = rows?.length ?? 0;
    const position = random(length + 2);
    switch (random(9)) {
      case 0: {
        const row = newRow();
        writeBoth((rows$) => void rows$.push(row));
        return;
      }
      case 1:
        writeBoth((rows$) => void rows$.remove((_row, index) => index === position));
        return;
      case 2: {
        const row = newRow();
        writeBoth((rows$, rowsNow) => {
          const nextRows = [...(rowsNow ?? [])];
          nextRows.splice(position, 0, row);
          rows$.set(nextRows);
        });
        return;
      }
      case 3: {
        const label = String.fromCharCode(97 + random(26));
        if (rows === null) {
          // (A field written below `null` makes an object of it, and this is a list)
          return;
        }
        writeBoth((rows$) => rows$[position].label.set(label as never));
        return;
      }
      case 4: {
        writeBoth((rows$, rowsNow) => rows$.set(rowsNow === null ? null : [...rowsNow].reverse()));
        return;
      }
      case 5: {
        const nextRows = random(3) === 0 ? null : [];
        writeBoth((rows$) => rows$.set(nextRows));
        return;
      }
      case 6: {
        const kept = rows?.map(() => random(2) === 0) ?? [];
        writeBoth((rows$, rowsNow) =>
          rows$.set(rowsNow?.filter((_row, index) => kept[index]) ?? null),
        );
        return;
      }
      case 7:
        writeBoth((rows$) => rows$.reset());
        return;
      default: {
        const first = newRow();
        const second = newRow();
        launchPods(() => {
          plain$.push(first);
          plain$.remove((row) => row?.id === rows?.[0]?.id);
          plain$.push(second);
        });
        launchPods(() => {
          ref$.push(first);
          ref$.remove((row) => row?.id === rows?.[0]?.id);
          ref$.push(second);
        });
      }
    }
  }

  for (let step = 0; step < stepCount; step += 1) {
    const position = random(6);
    held.push([plain$[position], ref$[position]]);
    writeSomething();

    const where = `seed ${seed}, step ${step}`;
    expect(ref$.peek(), `${where}: the list`).toEqual(plain$.peek());
    held.forEach(([plainItem$, refItem$], index) => {
      expect(refItem$.peek(), `${where}: held item pod ${index}`).toEqual(plainItem$.peek());
      expect((refItem$ as { get?: unknown }).get, `${where}: held item pod ${index}`).toBe(
        undefined,
      );
    });
  }
  expect(positionalRuns, `seed ${seed}: runs of the reader by position`).toBe(1);
}

describe('random writes to a ref pod and to a plain pod, side by side', () => {
  afterEach(() => {
    restorePods();
  });

  it('keeps every item pod of the ref pod where the plain pod keeps its own', () => {
    for (let seed = 1; seed <= 200; seed += 1) {
      runSequence(seed, 40);
    }
    // (Half a second alone; under coverage, beside the other gates on a busy machine, it
    // has passed the default five seconds, which says nothing about the pods)
  }, 60_000);
});
