import { describe, it, expect, afterEach } from 'vitest';
import { pod, satellite, launchPods, restorePods } from '../src';
import { setInstrumentationListener } from '../src/instrumentation';
import { holdSubscribers } from '../src/tracking';

interface Row {
  id: number;
  label: string;
}

function buildRows(count: number): Row[] {
  return Array.from({ length: count }, (_unused, index) => ({ id: index, label: `row ${index}` }));
}

/**
 * Remembers what a value looked like when the engine handed it out, so a test
 * can check afterwards that no later write changed it.
 */
function createWitness() {
  const handedOut: Array<{ value: unknown; copyWhenHandedOut: unknown }> = [];
  return {
    see<T>(value: T): T {
      handedOut.push({ value, copyWhenHandedOut: structuredClone(value) });
      return value;
    },
    expectNothingChanged(): void {
      for (const { value, copyWhenHandedOut } of handedOut) {
        expect(value).toEqual(copyWhenHandedOut);
      }
    },
  };
}

describe('writes inside one launch', () => {
  afterEach(() => {
    setInstrumentationListener(undefined);
    restorePods();
  });

  describe('what a launch leaves behind', () => {
    it('gives the list a new array and leaves the array from before the launch as it was', () => {
      const rowsBefore = buildRows(20);
      const rows$ = pod(rowsBefore);

      launchPods(() => {
        for (let index = 0; index < 20; index += 5) {
          rows$[index].label.set((label) => `${label} !!!`);
        }
      });

      expect(rows$.peek()).not.toBe(rowsBefore);
      expect(rowsBefore).toEqual(buildRows(20));
      expect(rows$.peek().map((row) => row.label)).toEqual(
        buildRows(20).map((row) => (row.id % 5 === 0 ? `${row.label} !!!` : row.label)),
      );
    });

    it('gives a changed item a new object and keeps the object of every unchanged item', () => {
      const rowsBefore = buildRows(6);
      const rows$ = pod(rowsBefore);

      launchPods(() => {
        rows$[1].label.set('first change');
        rows$[4].label.set('second change');
        rows$[1].label.set('third change');
      });

      const rowsAfter = rows$.peek();
      expect(rowsAfter[1]).not.toBe(rowsBefore[1]);
      expect(rowsAfter[4]).not.toBe(rowsBefore[4]);
      expect(rowsAfter[1]).toEqual({ id: 1, label: 'third change' });
      expect(rowsBefore[1]).toEqual({ id: 1, label: 'row 1' });
      for (const index of [0, 2, 3, 5]) {
        expect(rowsAfter[index]).toBe(rowsBefore[index]);
      }
    });

    it('gives every ancestor of the written pods a new object', () => {
      const stateBefore = { board: { rows: buildRows(4) }, title: 'Board' };
      const state$ = pod(stateBefore);

      launchPods(() => {
        state$.board.rows[0].label.set('a');
        state$.board.rows[3].label.set('b');
        state$.title.set('Changed');
      });

      const stateAfter = state$.peek();
      expect(stateAfter).not.toBe(stateBefore);
      expect(stateAfter.board).not.toBe(stateBefore.board);
      expect(stateAfter.board.rows).not.toBe(stateBefore.board.rows);
      expect(stateBefore).toEqual({ board: { rows: buildRows(4) }, title: 'Board' });
      expect(stateAfter.title).toBe('Changed');
      expect(stateAfter.board.rows.map((row) => row.label)).toEqual(['a', 'row 1', 'row 2', 'b']);
    });

    it('gives the next launch new objects again', () => {
      const rows$ = pod(buildRows(4));
      launchPods(() => {
        rows$[0].label.set('first launch');
        rows$[1].label.set('first launch');
      });
      const rowsBetween = rows$.peek();
      const copyOfRowsBetween = structuredClone(rowsBetween);

      launchPods(() => {
        rows$[0].label.set('second launch');
        rows$[2].label.set('second launch');
      });

      expect(rowsBetween).toEqual(copyOfRowsBetween);
      expect(rows$.peek()).not.toBe(rowsBetween);
      expect(rows$.peek()[1]).toBe(rowsBetween[1]);
    });

    it('never changes an object the user wrote into a pod', () => {
      const rows$ = pod(buildRows(3));
      const writtenRow = { id: 7, label: 'written by the user' };
      const writtenList = buildRows(3);

      launchPods(() => {
        rows$[0].label.set('copy the list');
        rows$[1].set(writtenRow);
        rows$[1].label.set('changed afterwards');
        rows$.set(writtenList);
        rows$[2].label.set('changed afterwards');
      });

      expect(writtenRow).toEqual({ id: 7, label: 'written by the user' });
      expect(writtenList).toEqual(buildRows(3));
      expect(rows$.peek()[2]).toEqual({ id: 2, label: 'changed afterwards' });
    });
  });

  describe('a value handed out during the launch is not changed by the writes that follow', () => {
    it('holds for the list read with .peek()', () => {
      const rows$ = pod(buildRows(5));
      const witness = createWitness();

      launchPods(() => {
        rows$[0].label.set('before the read');
        witness.see(rows$.peek());
        rows$[1].label.set('after the read');
        rows$[0].label.set('after the read');
      });

      witness.expectNothingChanged();
      expect(
        rows$
          .peek()
          .map((row) => row.label)
          .slice(0, 2),
      ).toEqual(['after the read', 'after the read']);
    });

    it('holds for the list read with .get()', () => {
      const rows$ = pod(buildRows(5));
      const witness = createWitness();

      launchPods(() => {
        rows$[0].label.set('before the read');
        witness.see(rows$.get());
        rows$[1].label.set('after the read');
      });

      witness.expectNothingChanged();
    });

    it('holds for an item read on its own', () => {
      const rows$ = pod(buildRows(5));
      const witness = createWitness();

      launchPods(() => {
        rows$[2].label.set('before the read');
        witness.see(rows$[2].peek());
        rows$[2].label.set('after the read');
      });

      witness.expectNothingChanged();
      expect(rows$.peek()[2].label).toBe('after the read');
    });

    it('holds for an ancestor read after a write deep inside it', () => {
      const state$ = pod({ board: { rows: buildRows(4) }, other: { rows: buildRows(2) } });
      const witness = createWitness();

      launchPods(() => {
        state$.board.rows[0].label.set('before the read');
        state$.other.rows[0].label.set('before the read');
        witness.see(state$.peek());
        // The first write after the read copies its own path; the branch next to it
        // still holds the copy the read has seen
        state$.board.rows[1].label.set('after the read');
        state$.other.rows[1].label.set('after the read');
        state$.other.rows[0].label.set('after the read');
      });

      witness.expectNothingChanged();
      expect(state$.other.rows.peek().map((row) => row.label)).toEqual([
        'after the read',
        'after the read',
      ]);
    });

    it('holds for a read-only view', () => {
      const rows$ = pod(buildRows(4));
      const witness = createWitness();

      launchPods(() => {
        rows$[0].label.set('before the read');
        witness.see(rows$.readonly().peek());
        witness.see(rows$.readonly()[0].get());
        rows$[0].label.set('after the read');
      });

      witness.expectNothingChanged();
    });

    it('holds for the previous value given to an updater function', () => {
      const rows$ = pod(buildRows(4));
      const witness = createWitness();

      launchPods(() => {
        rows$[0].label.set('before the updater');
        rows$[1].set((row) => ({ ...witness.see(row), label: 'from the updater' }));
        rows$.set((rows) => witness.see(rows).slice());
        rows$[0].label.set('after the updater');
        rows$[1].label.set('after the updater');
      });

      witness.expectNothingChanged();
    });

    it('holds for the previous value given to a comparator', () => {
      const witness = createWitness();
      const state$ = pod(
        { rows: buildRows(3) },
        {
          shouldUpdate: (_nextValue, previousValue) => {
            witness.see(previousValue);
            return true;
          },
        },
      );

      launchPods(() => {
        state$.rows[0].label.set('before the comparator');
        state$.set({ rows: state$.rows.peek() });
        state$.rows[0].label.set('after the comparator');
        state$.rows[1].label.set('after the comparator');
      });

      witness.expectNothingChanged();
    });

    it('holds for the items given to the function of .remove()', () => {
      const rows$ = pod(buildRows(5));
      const witness = createWitness();

      launchPods(() => {
        rows$[0].label.set('before the removal');
        rows$[4].label.set('before the removal');
        rows$.remove((row) => witness.see(row).id === 2);
        rows$[0].label.set('after the removal');
        rows$[3].label.set('after the removal');
      });

      witness.expectNothingChanged();
      expect(rows$.peek().map((row) => row.label)).toEqual([
        'after the removal',
        'row 1',
        'row 3',
        'after the removal',
      ]);
    });

    it('holds for a snapshot', () => {
      const rows$ = pod(buildRows(3));
      const witness = createWitness();

      launchPods(() => {
        rows$[0].label.set('before the snapshot');
        witness.see(rows$.snapshot());
        rows$[0].label.set('after the snapshot');
      });

      witness.expectNothingChanged();
    });

    it('holds for every state reported to DevTools', () => {
      const witness = createWitness();
      const reportedLabels: string[][] = [];
      setInstrumentationListener((kind, _label, _cause, value) => {
        if (kind === 'pod') {
          const state = witness.see(value) as { rows: Row[] };
          reportedLabels.push(state.rows.map((row) => row.label));
        }
      });
      const state$ = pod({ rows: buildRows(3) }, { identify: 'Board' });

      launchPods(() => {
        state$.rows[0].label.set('first');
        state$.rows[1].label.set('second');
        state$.rows[0].label.set('third');
      });

      witness.expectNothingChanged();
      expect(reportedLabels).toEqual([
        ['first', 'row 1', 'row 2'],
        ['first', 'second', 'row 2'],
        ['third', 'second', 'row 2'],
      ]);
    });

    it('holds for a value read by a satellite that a write inside the launch runs', () => {
      const rows$ = pod(buildRows(3));
      const trigger$ = pod(0);
      const witness = createWitness();
      satellite(() => {
        trigger$.get();
        witness.see(rows$.peek());
      });

      launchPods(() => {
        rows$[0].label.set('first launch');
        rows$[1].label.set('first launch');
      });
      trigger$.set(1);
      launchPods(() => {
        rows$[0].label.set('second launch');
        rows$[2].label.set('second launch');
      });

      witness.expectNothingChanged();
    });
  });

  describe('lists that change their length inside the launch', () => {
    it('keeps writing to the right items after a push', () => {
      const rows$ = pod(buildRows(3));

      launchPods(() => {
        rows$[0].label.set('before the push');
        rows$.push({ id: 3, label: 'pushed' });
        rows$[0].label.set('after the push');
        rows$[3].label.set('pushed and changed');
      });

      expect(rows$.peek().map((row) => row.label)).toEqual([
        'after the push',
        'row 1',
        'row 2',
        'pushed and changed',
      ]);
    });

    it('keeps the length pod right when a write past the end grows the list', () => {
      const numbers$ = pod([1, 2, 3]);
      const lengths: number[] = [];
      satellite(() => {
        lengths.push(numbers$.length.get());
      });

      launchPods(() => {
        numbers$[0].set(10);
        numbers$[4].set(50);
        numbers$[5].set(60);
      });

      expect(numbers$.peek()).toEqual([10, 2, 3, undefined, 50, 60]);
      expect(lengths).toEqual([3, 6]);
    });

    it('lets an item pod follow its item through a removal between two writes', () => {
      const rows$ = pod(buildRows(4));
      const lastRow$ = rows$[3];

      launchPods(() => {
        rows$[3].label.set('before the removal');
        rows$.remove((row) => row.id === 1);
        lastRow$.label.set('after the removal');
      });

      expect(rows$.peek()).toEqual([
        { id: 0, label: 'row 0' },
        { id: 2, label: 'row 2' },
        { id: 3, label: 'after the removal' },
      ]);
      expect(lastRow$.peek()).toBe(rows$.peek()[2]);
    });
  });

  describe('readers', () => {
    it('runs a satellite reading the list once, after the launch', () => {
      const rows$ = pod(buildRows(10));
      const seenLabels: string[][] = [];
      satellite(() => {
        seenLabels.push(rows$.get().map((row) => row.label));
      });

      launchPods(() => {
        rows$[0].label.set('a');
        rows$[9].label.set('b');
        rows$[0].label.set('c');
      });

      expect(seenLabels).toHaveLength(2);
      expect(seenLabels[1][0]).toBe('c');
      expect(seenLabels[1][9]).toBe('b');
    });

    it('gives an onChange listener the array from before the launch as the previous value', () => {
      const rowsBefore = buildRows(3);
      const rows$ = pod(rowsBefore);
      const calls: Array<{ value: Row[]; previousValue: Row[] }> = [];
      rows$.onChange((value, previousValue) => calls.push({ value, previousValue }));

      launchPods(() => {
        rows$[0].label.set('a');
        rows$[1].label.set('b');
      });

      expect(calls).toHaveLength(1);
      expect(calls[0].previousValue).toBe(rowsBefore);
      expect(calls[0].previousValue).toEqual(buildRows(3));
      expect(calls[0].value).toBe(rows$.peek());
    });

    it('wakes the reader of one item for every write to that item only', () => {
      const rows$ = pod(buildRows(4));
      const labelsOfFirstRow: string[] = [];
      const labelsOfLastRow: string[] = [];
      satellite(() => {
        labelsOfFirstRow.push(rows$[0].label.get());
      });
      satellite(() => {
        labelsOfLastRow.push(rows$[3].label.get());
      });

      launchPods(() => {
        rows$[0].label.set('a');
        rows$[1].label.set('b');
      });
      launchPods(() => {
        rows$[1].label.set('c');
        rows$[2].label.set('d');
      });

      expect(labelsOfFirstRow).toEqual(['row 0', 'a']);
      expect(labelsOfLastRow).toEqual(['row 3']);
    });
  });

  describe('a write that is refused', () => {
    it('changes nothing when an ancestor has become an atomic value inside the launch', () => {
      const state$ = pod<{ board: { rows: Row[] } | Date }>({ board: { rows: buildRows(2) } });
      const rows$ = (state$.board as unknown as { rows: typeof state$ }).rows as unknown as {
        [index: number]: { label: { set(label: string): void } };
      };
      const launchedAt = new Date(0);

      expect(() =>
        launchPods(() => {
          rows$[0].label.set('accepted');
          state$.board.set(launchedAt);
          rows$[0].label.set('refused');
        }),
      ).toThrow('Rocket State: atomic values have no child pods');

      expect(state$.peek()).toEqual({ board: launchedAt });
      expect(state$.peek().board).toBe(launchedAt);
    });
  });

  describe('holdSubscribers()', () => {
    it('leaves what was read after it untouched by the writes of a later launch', () => {
      const rows$ = pod(buildRows(3));
      const heldSubscribers = new Set<never>();

      holdSubscribers(heldSubscribers, () => {
        rows$[0].label.set('held');
        rows$[1].label.set('held');
      });
      const rowsAfterHolding = rows$.peek();
      const copyOfRowsAfterHolding = structuredClone(rowsAfterHolding);
      launchPods(() => {
        rows$[0].label.set('launched');
        rows$[2].label.set('launched');
      });

      expect(rowsAfterHolding).toEqual(copyOfRowsAfterHolding);
    });
  });

  describe('any mix of writes and reads', () => {
    it('ends in the state a plain copy-on-write model ends in, and changes nothing it handed out', () => {
      // A small deterministic generator, so a failure can be repeated
      let seed = 20261124;
      const random = (limit: number): number => {
        seed = (seed + 0x6d2b79f5) | 0;
        let mixed = Math.imul(seed ^ (seed >>> 15), 1 | seed);
        mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
        return ((mixed ^ (mixed >>> 14)) >>> 0) % limit;
      };
      const actionCounts = new Array<number>(12).fill(0);

      for (let round = 0; round < 60; round += 1) {
        const state$ = pod({ lists: [buildRows(6), buildRows(6)], counter: 0 });
        let model = structuredClone(state$.peek());
        const witness = createWitness();

        launchPods(() => {
          for (let step = 0; step < 40; step += 1) {
            const listIndex = random(2);
            const rows = model.lists[listIndex];
            const rowIndex = random(rows.length);
            const label = `round ${round} step ${step}`;
            const action = random(12);
            actionCounts[action] += 1;
            if (action < 6) {
              state$.lists[listIndex][rowIndex].label.set(label);
              rows[rowIndex] = { ...rows[rowIndex], label };
            } else if (action === 6) {
              state$.lists[listIndex][rowIndex].set({ id: step, label });
              rows[rowIndex] = { id: step, label };
            } else if (action === 7) {
              state$.counter.set((counter) => counter + 1);
              model.counter += 1;
            } else if (action === 8) {
              state$.lists[listIndex].push({ id: 100 + step, label });
              rows.push({ id: 100 + step, label });
            } else if (action === 9 && rows.length > 3) {
              const removedId = rows[rowIndex].id;
              state$.lists[listIndex].remove((row) => row.id === removedId);
              model.lists[listIndex] = rows.filter((row) => row.id !== removedId);
            } else if (action === 10) {
              witness.see(state$.lists[listIndex].peek());
            } else {
              witness.see([state$.peek(), state$.lists[listIndex][rowIndex].get()][random(2)]);
            }
            model = { ...model, lists: model.lists.slice() };
          }
        });

        expect(state$.peek()).toEqual(model);
        witness.expectNothingChanged();
      }
      // Every kind of step took part
      expect(Math.min(...actionCounts)).toBeGreaterThan(50);
    });
  });
});
