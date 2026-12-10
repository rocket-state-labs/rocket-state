import { describe, it, expect, afterEach } from 'vitest';
import { pod, satellite, launchPods, restorePods } from '../src';

/**
 * Random sequences of writes, checked after every launch against a plain model that
 * knows nothing of the engine. Each sequence comes from a seed, and every failed
 * expectation names its seed and step, so a failure can be run again exactly.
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
  done: boolean;
}

interface AppState {
  title: string;
  settings: { theme: string; size: number };
  rows: Row[];
  tags: string[];
}

const TITLES = ['Inbox', 'Today', 'Archive'];
const THEMES = ['light', 'dark', 'contrast'];

/** How often each part of the state really changed during one launch, according to the model. */
interface ChangeCounts {
  title: number;
  theme: number;
  settings: number;
  rows: number;
  length: number;
  tags: number;
  any: number;
}

function noChanges(): ChangeCounts {
  return { title: 0, theme: 0, settings: 0, rows: 0, length: 0, tags: 0, any: 0 };
}

/**
 * What the model knows about one pod of a list item: where it is, or that its item
 * left the list. This is the documented rule ("List item pods follow their items"),
 * written down a second time without looking at how the engine does it.
 */
interface ItemPodModel {
  handle: { peek(): unknown };
  position: number;
  isDetached: boolean;
  wasWrittenWhileDetached: boolean;
}

describe('random writes against a plain model', () => {
  afterEach(() => {
    restorePods();
  });

  describe('a state of values, an object, a list of objects and a list of strings', () => {
    function runSequence(seed: number, stepCount: number): Record<string, number> {
      const random = createRandom(seed);
      const actionCounts: Record<string, number> = {};
      const count = (action: string): void => {
        actionCounts[action] = (actionCounts[action] ?? 0) + 1;
      };
      let nextId = 1;
      const buildRow = (): Row => {
        nextId += 1;
        return { id: nextId, label: `row ${nextId}`, done: random(2) === 0 };
      };

      let model: AppState = {
        title: TITLES[0],
        settings: { theme: THEMES[0], size: 1 },
        rows: [buildRow(), buildRow(), buildRow(), buildRow()],
        tags: ['a', 'b'],
      };
      const state$ = pod<AppState>(structuredClone(model));
      let changes = noChanges();

      // ---- the model's side of every write -------------------------------------------
      const itemPods: ItemPodModel[] = [];
      const tagPods: Array<{ handle: { peek(): unknown }; position: number }> = [];

      function rowPodAt(position: number): (typeof state$.rows)[number] {
        const handle = state$.rows[position];
        const known = itemPods.find(
          (itemPod) => !itemPod.isDetached && itemPod.position === position,
        );
        if (known === undefined) {
          itemPods.push({ handle, position, isDetached: false, wasWrittenWhileDetached: false });
        } else {
          // One position, one pod: asking again gives the pod given before
          expect(handle, `seed ${seed}: the pod of position ${position}`).toBe(known.handle);
        }
        return handle;
      }

      /** `oldIndexOf[newIndex]` is where that item was before, or -1 for an item that is new. */
      function modelRowsReplaced(nextRows: Row[], oldIndexOf: number[]): void {
        const previousLength = model.rows.length;
        if (nextRows.length !== previousLength) {
          const newIndexOf = new Map<number, number>();
          oldIndexOf.forEach((oldIndex, newIndex) => {
            if (oldIndex >= 0) {
              newIndexOf.set(oldIndex, newIndex);
            }
          });
          const takenPositions = new Set<number>();
          const podsOfItems = itemPods.filter(
            (itemPod) => !itemPod.isDetached && itemPod.position < previousLength,
          );
          const podsOfEmptySlots = itemPods.filter(
            (itemPod) => !itemPod.isDetached && itemPod.position >= previousLength,
          );
          for (const itemPod of podsOfItems) {
            const newIndex = newIndexOf.get(itemPod.position);
            if (newIndex === undefined) {
              itemPod.isDetached = true;
            } else {
              itemPod.position = newIndex;
              takenPositions.add(newIndex);
            }
          }
          for (const itemPod of podsOfEmptySlots) {
            if (takenPositions.has(itemPod.position)) {
              itemPod.isDetached = true;
            }
          }
          changes.length += 1;
        }
        model = { ...model, rows: nextRows };
        changes.rows += 1;
        changes.any += 1;
      }

      function modelRowChanged(position: number, nextRow: Row): void {
        const nextRows = model.rows.slice();
        nextRows[position] = nextRow;
        model = { ...model, rows: nextRows };
        changes.rows += 1;
        changes.any += 1;
      }

      // ---- one random write, made on the pod and on the model -------------------------
      function writeSomething(): void {
        const action = random(20);
        const rowCount = model.rows.length;

        if (action === 0) {
          count('title');
          const title = TITLES[random(TITLES.length)];
          state$.title.set(title);
          if (title !== model.title) {
            model = { ...model, title };
            changes.title += 1;
            changes.any += 1;
          }
        } else if (action === 1) {
          count('theme');
          const theme = THEMES[random(THEMES.length)];
          state$.settings.theme.set(theme);
          if (theme !== model.settings.theme) {
            model = { ...model, settings: { ...model.settings, theme } };
            changes.theme += 1;
            changes.settings += 1;
            changes.any += 1;
          }
        } else if (action === 2) {
          count('settings');
          // A new object every time, sometimes with the theme it had
          const settings = { theme: THEMES[random(THEMES.length)], size: random(3) };
          state$.settings.set(settings);
          if (settings.theme !== model.settings.theme) {
            changes.theme += 1;
          }
          model = { ...model, settings: { ...settings } };
          changes.settings += 1;
          changes.any += 1;
        } else if (action <= 5 && rowCount > 0) {
          count('row label');
          const position = random(rowCount);
          const label = `label ${random(4)}`;
          rowPodAt(position).label.set(label);
          if (label !== model.rows[position].label) {
            modelRowChanged(position, { ...model.rows[position], label });
          }
        } else if (action === 6 && rowCount > 0) {
          count('row done');
          const position = random(rowCount);
          rowPodAt(position).done.set((done) => !done);
          modelRowChanged(position, { ...model.rows[position], done: !model.rows[position].done });
        } else if (action === 7 && rowCount > 0) {
          count('row replaced');
          const position = random(rowCount);
          const row = buildRow();
          rowPodAt(position).set(row);
          modelRowChanged(position, { ...row });
        } else if (action === 8) {
          count('push');
          const added = Array.from({ length: 1 + random(3) }, buildRow);
          state$.rows.push(...added);
          modelRowsReplaced(
            model.rows.concat(structuredClone(added)),
            model.rows.map((_row, index) => index).concat(added.map(() => -1)),
          );
        } else if (action === 9 && rowCount > 0) {
          count('remove one');
          const removedId = model.rows[random(rowCount)].id;
          const removed = state$.rows.remove((row) => row.id === removedId);
          expect(removed, `seed ${seed}: what remove() returns`).toHaveLength(1);
          const oldIndexOf = model.rows.map((_row, index) => index);
          modelRowsReplaced(
            model.rows.filter((row) => row.id !== removedId),
            oldIndexOf.filter((oldIndex) => model.rows[oldIndex].id !== removedId),
          );
        } else if (action === 10 && model.rows.some((row) => row.done)) {
          count('remove several');
          state$.rows.remove((row) => row.done);
          const oldIndexOf = model.rows.map((_row, index) => index);
          modelRowsReplaced(
            model.rows.filter((row) => !row.done),
            oldIndexOf.filter((oldIndex) => !model.rows[oldIndex].done),
          );
        } else if (action === 11 && rowCount > 1) {
          count('swap');
          const first = random(rowCount);
          const second = (first + 1 + random(rowCount - 1)) % rowCount;
          const oldIndexOf = model.rows.map((_row, index) => index);
          oldIndexOf[first] = second;
          oldIndexOf[second] = first;
          const current = state$.rows.peek();
          state$.rows.set(oldIndexOf.map((oldIndex) => current[oldIndex]));
          modelRowsReplaced(
            oldIndexOf.map((oldIndex) => model.rows[oldIndex]),
            oldIndexOf,
          );
        } else if (action === 12 && rowCount > 0) {
          count('filter and reorder');
          // Some items leave, the others come back in another order
          const oldIndexOf = model.rows
            .map((_row, index) => index)
            .filter(() => random(4) !== 0)
            .sort(() => random(3) - 1);
          const current = state$.rows.peek();
          state$.rows.set(oldIndexOf.map((oldIndex) => current[oldIndex]));
          modelRowsReplaced(
            oldIndexOf.map((oldIndex) => model.rows[oldIndex]),
            oldIndexOf,
          );
        } else if (action === 13) {
          count('insert');
          const position = random(rowCount + 1);
          const row = buildRow();
          const oldIndexOf = model.rows.map((_row, index) => index);
          oldIndexOf.splice(position, 0, -1);
          const current = state$.rows.peek();
          state$.rows.set(oldIndexOf.map((oldIndex) => (oldIndex < 0 ? row : current[oldIndex])));
          modelRowsReplaced(
            oldIndexOf.map((oldIndex) => (oldIndex < 0 ? { ...row } : model.rows[oldIndex])),
            oldIndexOf,
          );
        } else if (action === 14 && random(3) === 0) {
          count('new rows');
          // Every item is another object: no pod has an item to follow
          const rows = Array.from({ length: random(7) }, buildRow);
          state$.rows.set(rows);
          modelRowsReplaced(
            structuredClone(rows),
            rows.map(() => -1),
          );
        } else if (action === 15) {
          const choice = random(5);
          const removedIndex = random(model.tags.length + 1);
          if (choice === 0) {
            count('push a tag');
            // (`concat` keeps an empty slot empty, as `.push()` must)
            const tags = model.tags.concat(`tag ${random(5)}`);
            state$.tags.push(tags[tags.length - 1]);
            model = { ...model, tags };
          } else if (choice === 1 && removedIndex in model.tags) {
            count('remove a tag');
            state$.tags.remove((_tag, position) => position === removedIndex);
            // An empty slot stays one, and moves down with the tags after it
            const tags: string[] = [];
            model.tags.forEach((tag, position) => {
              if (position !== removedIndex) {
                tags[position < removedIndex ? position : position - 1] = tag;
              }
            });
            tags.length = model.tags.length - 1;
            model = { ...model, tags };
          } else {
            count('tags');
            const tags =
              random(2) === 0
                ? model.tags.concat(`tag ${random(5)}`)
                : model.tags.slice(0, random(model.tags.length + 1));
            if (choice === 2) {
              // A tag past the end leaves an empty slot before it
              tags[tags.length + 1] = `tag ${random(5)}`;
            }
            state$.tags.set(tags);
            model = { ...model, tags: tags.slice() };
          }
          changes.tags += 1;
          changes.any += 1;
        } else if (action === 16 && random(4) === 0) {
          count('whole state');
          const rows = Array.from({ length: random(6) }, buildRow);
          const next: AppState = {
            title: TITLES[random(TITLES.length)],
            settings: { theme: THEMES[random(THEMES.length)], size: random(3) },
            rows,
            tags: ['x'],
          };
          if (next.title !== model.title) {
            changes.title += 1;
          }
          if (next.settings.theme !== model.settings.theme) {
            changes.theme += 1;
          }
          changes.settings += 1;
          changes.tags += 1;
          state$.set(next);
          const { title, settings, tags } = structuredClone(next);
          model = { ...model, title, settings, tags };
          modelRowsReplaced(
            structuredClone(rows),
            rows.map(() => -1),
          );
        } else if (action === 17) {
          count('pod past the end');
          rowPodAt(rowCount + random(3));
        } else if (action === 18) {
          count('tag pod');
          const position = random(model.tags.length + 2);
          tagPods.push({ handle: state$.tags[position], position });
        } else if (action === 19) {
          const detached = itemPods.find(
            (itemPod) => itemPod.isDetached && !itemPod.wasWrittenWhileDetached,
          );
          if (detached !== undefined) {
            count('write to a detached pod');
            // Its item left the list: the write must not reach the list
            (detached.handle as (typeof state$.rows)[number]).label.set('written after leaving');
            detached.wasWrittenWhileDetached = true;
          }
        }
      }

      // ---- readers, whose runs are counted per launch ----------------------------------
      const runs = { title: 0, theme: 0, settings: 0, length: 0, root: 0, rootListener: 0 };
      const seen: {
        title?: string;
        theme?: string;
        settings?: AppState['settings'];
        length?: number;
        root?: AppState;
        listenerValue?: AppState;
        listenerPrevious?: AppState;
      } = {};
      const stopReaders = [
        satellite(() => {
          seen.title = state$.title.get();
          runs.title += 1;
        }),
        satellite(() => {
          seen.theme = state$.settings.theme.get();
          runs.theme += 1;
        }),
        satellite(() => {
          seen.settings = state$.settings.get();
          runs.settings += 1;
        }),
        satellite(() => {
          seen.length = state$.rows.length.get();
          runs.length += 1;
        }),
        satellite(() => {
          seen.root = state$.get();
          runs.root += 1;
        }),
        state$.onChange((value, previousValue) => {
          seen.listenerValue = value;
          seen.listenerPrevious = previousValue;
          runs.rootListener += 1;
        }),
      ];

      // ---- the sequence ----------------------------------------------------------------
      for (let step = 0; step < stepCount; step += 1) {
        const where = `seed ${seed} step ${step}`;
        const modelBefore = model;
        const stateBefore = state$.peek();
        changes = noChanges();
        for (const key of Object.keys(runs) as Array<keyof typeof runs>) {
          runs[key] = 0;
        }

        const writeCount = 1 + random(5);
        if (writeCount === 1 && random(2) === 0) {
          // A write on its own is a launch too
          writeSomething();
        } else {
          launchPods(() => {
            for (let write = 0; write < writeCount; write += 1) {
              writeSomething();
            }
          });
        }

        // The state is the model's
        const stateAfter = state$.peek();
        expect(stateAfter, where).toEqual(model);
        // (`toEqual` takes an empty slot for `undefined`: the slots that hold something)
        expect(Object.keys(stateAfter.tags), `${where}: tags held`).toEqual(
          Object.keys(model.tags),
        );

        // A part that did not change is the object it was; a part that changed is another
        expect(stateAfter === stateBefore, `${where}: root kept`).toBe(changes.any === 0);
        expect(stateAfter.settings === stateBefore.settings, `${where}: settings kept`).toBe(
          changes.settings === 0,
        );
        expect(stateAfter.rows === stateBefore.rows, `${where}: rows kept`).toBe(
          changes.rows === 0,
        );
        expect(stateAfter.tags === stateBefore.tags, `${where}: tags kept`).toBe(
          changes.tags === 0,
        );
        // ... and so is every row the model did not touch
        for (const rowBefore of stateBefore.rows) {
          const modelRowBefore = modelBefore.rows.find((row) => row.id === rowBefore.id);
          const isUntouched = model.rows.includes(modelRowBefore as Row);
          if (isUntouched) {
            expect(stateAfter.rows, `${where}: row ${rowBefore.id} kept`).toContain(rowBefore);
          }
        }
        // Nothing the engine handed out before the launch was changed by it
        expect(stateBefore, `${where}: the state from before the launch`).toEqual(modelBefore);

        // Every pod of a list item is where the rule says it is
        for (const itemPod of itemPods) {
          if (itemPod.wasWrittenWhileDetached) {
            continue;
          }
          if (itemPod.isDetached) {
            expect(itemPod.handle.peek(), `${where}: a pod whose item left`).toBeUndefined();
          } else {
            expect(itemPod.handle.peek(), `${where}: the pod at ${itemPod.position}`).toBe(
              stateAfter.rows[itemPod.position],
            );
            expect(state$.rows[itemPod.position], `${where}: the pod at ${itemPod.position}`).toBe(
              itemPod.handle,
            );
          }
        }
        // The pods of strings never move
        for (const tagPod of tagPods) {
          expect(tagPod.handle.peek(), `${where}: tag pod ${tagPod.position}`).toBe(
            stateAfter.tags[tagPod.position],
          );
        }

        // Readers: at most once per launch, once when their value is another, never when
        // nothing they read was written
        const expectRuns = (
          reader: keyof typeof runs,
          changeCount: number,
          isDifferent: boolean,
        ) => {
          if (changeCount === 0) {
            expect(runs[reader], `${where}: ${reader} reader, nothing changed`).toBe(0);
          } else if (isDifferent) {
            expect(runs[reader], `${where}: ${reader} reader, value changed`).toBe(1);
          } else {
            expect(runs[reader], `${where}: ${reader} reader, changed and back`).toBeLessThan(2);
          }
        };
        expectRuns('title', changes.title, model.title !== modelBefore.title);
        expectRuns('theme', changes.theme, model.settings.theme !== modelBefore.settings.theme);
        expectRuns('settings', changes.settings, true);
        expectRuns('length', changes.length, model.rows.length !== modelBefore.rows.length);
        expectRuns('root', changes.any, true);
        expectRuns('rootListener', changes.any, true);
        expect(seen.title, where).toBe(model.title);
        expect(seen.theme, where).toBe(model.settings.theme);
        expect(seen.settings, where).toBe(stateAfter.settings);
        expect(seen.length, where).toBe(model.rows.length);
        expect(seen.root, where).toBe(stateAfter);
        if (changes.any > 0) {
          expect(seen.listenerValue, `${where}: listener value`).toBe(stateAfter);
          expect(seen.listenerPrevious, `${where}: listener previous value`).toBe(stateBefore);
        }
      }

      stopReaders.forEach(([stop]) => stop());
      return actionCounts;
    }

    it.each([1, 2, 3, 4, 5, 6, 7, 8])(
      'ends every launch in the state of the model, with each pod where the rule puts it (seed %i)',
      (seed) => {
        const actionCounts = runSequence(seed * 7919, 400);

        // Every kind of write took part in the sequence
        for (const action of [
          'title',
          'theme',
          'settings',
          'row label',
          'row done',
          'row replaced',
          'push',
          'remove one',
          'remove several',
          'swap',
          'filter and reorder',
          'insert',
          'new rows',
          'tags',
          'push a tag',
          'remove a tag',
          'whole state',
          'pod past the end',
          'tag pod',
          'write to a detached pod',
        ]) {
          expect(actionCounts[action] ?? 0, `seed ${seed}: "${action}" writes`).toBeGreaterThan(0);
        }
      },
    );
  });

  describe('computed pods that read each other', () => {
    function runSequence(seed: number, stepCount: number): void {
      const random = createRandom(seed);
      const sources = [pod(1), pod(2), pod(3), pod(4), pod(5)];
      const useSum$ = pod(true);
      const computeCounts = { sum: 0, product: 0, pick: 0, total: 0, parity: 0 };

      const sum$ = pod(() => {
        computeCounts.sum += 1;
        return sources[0].get() + sources[1].get();
      });
      const product$ = pod(() => {
        computeCounts.product += 1;
        return sources[2].get() * sources[3].get();
      });
      // Reads one of two computed pods, depending on a third pod
      const pick$ = pod(() => {
        computeCounts.pick += 1;
        return useSum$.get() ? sum$.get() : product$.get();
      });
      // Reaches `sum$` by two ways
      const total$ = pod(() => {
        computeCounts.total += 1;
        return pick$.get() + sum$.get() + sources[4].get();
      });
      const parity$ = pod(() => {
        computeCounts.parity += 1;
        return Math.abs(total$.get()) % 2;
      });

      const values = [1, 2, 3, 4, 5];
      let useSum = true;
      const expected = () => {
        const sum = values[0] + values[1];
        const product = values[2] * values[3];
        const pick = useSum ? sum : product;
        const total = pick + sum + values[4];
        return { sum, product, pick, total, parity: Math.abs(total) % 2 };
      };

      let parityRuns = 0;
      let totalRuns = 0;
      let stopParityReader: (() => void) | undefined;
      let stopTotalReader: (() => void) | undefined;
      const startReaders = (): void => {
        [stopParityReader] = satellite(() => {
          parity$.get();
          parityRuns += 1;
        });
        [stopTotalReader] = satellite(() => {
          // Whenever this runs, every computed pod it reads fits the sources as they are now
          const sourceValues = sources.map((source$) => source$.peek());
          const sum = sourceValues[0] + sourceValues[1];
          const pick = useSum$.peek() ? sum : sourceValues[2] * sourceValues[3];
          expect(sum$.get(), `seed ${seed}: sum seen by a reader`).toBe(sum);
          expect(total$.get(), `seed ${seed}: total seen by a reader`).toBe(
            pick + sum + sourceValues[4],
          );
          totalRuns += 1;
        });
      };
      const stopReaders = (): void => {
        stopParityReader?.();
        stopTotalReader?.();
        stopParityReader = undefined;
        stopTotalReader = undefined;
      };
      startReaders();

      for (let step = 0; step < stepCount; step += 1) {
        const where = `seed ${seed} step ${step}`;
        const before = expected();
        const hasReaders = stopParityReader !== undefined;
        parityRuns = 0;
        totalRuns = 0;
        for (const key of Object.keys(computeCounts) as Array<keyof typeof computeCounts>) {
          computeCounts[key] = 0;
        }

        let readInsideLaunch = false;
        launchPods(() => {
          const writeCount = 1 + random(4);
          for (let write = 0; write < writeCount; write += 1) {
            const action = random(8);
            if (action < 5) {
              const value = random(6) - 1;
              values[action] = value;
              sources[action].set(value);
            } else if (action === 5) {
              useSum = !useSum;
              useSum$.set(useSum);
            } else if (action === 6) {
              values[0] += 1;
              sources[0].set((value) => value + 1);
            } else {
              // A read in the middle of a launch sees the writes made so far
              readInsideLaunch = true;
              expect(total$.get(), `${where}: total inside the launch`).toBe(expected().total);
            }
          }
        });

        const after = expected();
        if (hasReaders) {
          // A reader runs at most once, and not at all when its value came out the same
          expect(parityRuns, `${where}: parity reader`).toBe(
            before.parity === after.parity ? 0 : 1,
          );
          expect(totalRuns, `${where}: total reader`).toBeLessThan(2);
          if (before.total !== after.total || before.sum !== after.sum) {
            expect(totalRuns, `${where}: total reader, value changed`).toBe(1);
          }
          if (!readInsideLaunch) {
            // Each computed pod is worked out once per launch at most, whatever leads to it
            for (const key of Object.keys(computeCounts) as Array<keyof typeof computeCounts>) {
              expect(computeCounts[key], `${where}: ${key} computed`).toBeLessThan(2);
            }
          }
        }

        expect(sum$.get(), `${where}: sum`).toBe(after.sum);
        expect(product$.get(), `${where}: product`).toBe(after.product);
        expect(pick$.get(), `${where}: pick`).toBe(after.pick);
        expect(total$.get(), `${where}: total`).toBe(after.total);
        expect(parity$.get(), `${where}: parity`).toBe(after.parity);

        // Now and then nobody subscribes for a while: the computed pods must still be right
        if (random(10) === 0) {
          if (hasReaders) {
            stopReaders();
          } else {
            startReaders();
          }
        }
      }
      stopReaders();
    }

    it.each([11, 12, 13, 14, 15, 16])(
      'always read as the model works them out, and wake a reader once at most (seed %i)',
      (seed) => {
        runSequence(seed * 104729, 600);
      },
    );
  });

  describe('the fields of a computed pod', () => {
    interface Report {
      total: number;
      label: string;
      counts: { even: number; odd: number };
      values: number[];
    }

    function buildReport(values: number[], title: string): Report {
      const evenCount = values.filter((value) => value % 2 === 0).length;
      return {
        total: values.reduce((sum, value) => sum + value, 0),
        label: `${title}: ${values.length}`,
        counts: { even: evenCount, odd: values.length - evenCount },
        // (Never the same array twice, like the result of any `map`)
        values: values.map((value) => value * 10),
      };
    }

    /** Where `counts.odd` is in the list of fields below: the one also read inside a launch. */
    const ODD_COUNT = 3;

    /** What each field reader read: asked of the model and of the pods alike. */
    function readFields(report: Report): Array<number | string | undefined> {
      return [
        report.total,
        report.label,
        report.counts.even,
        report.counts.odd,
        report.values.length,
        report.values[0],
        report.values[2],
      ];
    }

    function runSequence(seed: number, stepCount: number): void {
      const random = createRandom(seed);
      const values$ = pod([1, 2, 3]);
      const title$ = pod('Inbox');
      const unrelated$ = pod(0);
      let reportRuns = 0;
      const report$ = pod(() => {
        reportRuns += 1;
        return buildReport(values$.get(), title$.get());
      });
      const fields = [
        report$.total,
        report$.label,
        report$.counts.even,
        report$.counts.odd,
        report$.values.length,
        report$.values[0],
        report$.values[2],
      ];
      // A computed pod on top of two fields, as a reader would write one
      const evenShare$ = pod(
        () => `${report$.counts.even.get()} of ${report$.values.length.get()}`,
      );

      let values = [1, 2, 3];
      let title = 'Inbox';
      const fieldRuns = fields.map(() => 0);
      let shareRuns = 0;
      let stopReaders: Array<() => void> = [];
      const startReaders = (): void => {
        stopReaders = fields.map(
          (field$, index) =>
            satellite(() => {
              field$.get();
              fieldRuns[index] += 1;
            })[0],
        );
        stopReaders.push(
          satellite(() => {
            evenShare$.get();
            shareRuns += 1;
          })[0],
        );
      };
      startReaders();

      for (let step = 0; step < stepCount; step += 1) {
        const where = `seed ${seed} step ${step}`;
        const before = buildReport(values, title);
        const hasReaders = stopReaders.length > 0;
        fieldRuns.fill(0);
        shareRuns = 0;
        reportRuns = 0;

        let readOddInsideLaunch = false;
        launchPods(() => {
          const writeCount = 1 + random(3);
          for (let write = 0; write < writeCount; write += 1) {
            const action = random(7);
            if (action === 0) {
              values = [...values, random(9)];
              values$.push(values[values.length - 1]);
            } else if (action === 1 && values.length > 0) {
              const index = random(values.length);
              values = values.filter((_, position) => position !== index);
              values$.remove((_, position) => position === index);
            } else if (action === 2 && values.length > 0) {
              const index = random(values.length);
              const value = random(9);
              values = values.map((item, position) => (position === index ? value : item));
              values$[index].set(value);
            } else if (action === 3) {
              title = TITLES[random(TITLES.length)];
              title$.set(title);
            } else if (action === 4) {
              unrelated$.set((count) => count + 1);
            } else if (action === 5) {
              // A read in the middle of a launch sees the writes made so far
              readOddInsideLaunch = true;
              expect(report$.counts.odd.get(), `${where}: odd inside the launch`).toBe(
                buildReport(values, title).counts.odd,
              );
            } else {
              values = [];
              values$.set([]);
            }
          }
        });

        const after = buildReport(values, title);
        const fieldsBefore = readFields(before);
        const fieldsAfter = readFields(after);
        if (hasReaders) {
          // A field's reader runs once when its field came out different, and not otherwise
          fields.forEach((_, index) => {
            const hasChanged = !Object.is(fieldsBefore[index], fieldsAfter[index]);
            if (index === ODD_COUNT && readOddInsideLaunch && !hasChanged) {
              // Read in the middle of the launch, the field may have held another value
              // then and come back to this one: like a pod written twice, it may wake
              expect(fieldRuns[index], `${where}: reader of field ${index}`).toBeLessThan(2);
              return;
            }
            expect(fieldRuns[index], `${where}: reader of field ${index}`).toBe(hasChanged ? 1 : 0);
          });
          const shareChanged =
            before.counts.even !== after.counts.even ||
            before.values.length !== after.values.length;
          expect(shareRuns, `${where}: reader of the computed pod on two fields`).toBe(
            shareChanged ? 1 : 0,
          );
        }
        fields.forEach((field$, index) => {
          expect(field$.get(), `${where}: field ${index}`).toBe(fieldsAfter[index]);
        });
        expect(report$.get(), `${where}: the whole report`).toEqual(after);
        expect(evenShare$.get(), `${where}: share`).toBe(
          `${after.counts.even} of ${after.values.length}`,
        );

        // Now and then nobody subscribes for a while: the fields must still be right
        if (random(10) === 0) {
          if (hasReaders) {
            stopReaders.forEach((stop) => stop());
            stopReaders = [];
          } else {
            startReaders();
          }
        }
      }
      stopReaders.forEach((stop) => stop());
    }

    it.each([21, 22, 23, 24, 25, 26])(
      'always read as the model works them out, and wake a reader only for its own field (seed %i)',
      (seed) => {
        runSequence(seed * 104729, 600);
      },
    );
  });
});
