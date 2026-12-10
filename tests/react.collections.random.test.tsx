import React, { StrictMode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { launchPods, pod, restorePods, type Pod, type ReadonlyPod } from '../src';
import { enableMapsAndSets } from '../src/collections/react';
import { getPodNode } from '../src/handle';
import { Satellite, usePodValue } from '../src/react';
import { act, cleanup, countSubscribers, render } from './helpers/reactHarness';

// Seeded sequences are seconds of work, and several times that while every gate shares
// the processor (`pnpm gates`): a test's usual time limit is no measure of them
vi.setConfig({ testTimeout: 30_000 });

// The switch is global and is never switched off: this file has a module registry of its own
enableMapsAndSets();

/**
 * Random sequences of writes to a `Map` and to a `Set` on screen (or to the one a
 * computed pod on screen copies), checked after every step against a plain `Map` or `Set`: the rows React shows are the model's, in its
 * order; a row whose key stayed is the element it was (React moved it, at most); and a
 * row whose entry is the very value it was renders not at all. Every failed expectation
 * names its seed and step, so a failure can be run again.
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
  label: string;
}

interface Variant {
  name: string;
  seed: number;
  kind: 'Map' | 'Set';
  startSize: number;
  stepCount: number;
  /** Every row also reads a pod that is not part of its entry. */
  readsOutsidePod: boolean;
  isStrict: boolean;
  /** Every step's writes are made outside `act()`. */
  writesIn?: 'timer' | 'transition';
  /**
   * The list shows a computed pod that copies the collection (a new `Map` or `Set` at
   * every change, with the very values of the written one), not the pod written to.
   */
  isComputed?: boolean;
}

const hasTransitions = typeof React.startTransition === 'function';

/** Lets React render what a timer or a transition scheduled. */
async function settle(): Promise<void> {
  for (let turn = 0; turn < 6; turn += 1) {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
}

const VARIANTS: Variant[] = [
  {
    name: 'a small Map',
    seed: 301,
    kind: 'Map',
    startSize: 8,
    stepCount: 250,
    readsOutsidePod: false,
    isStrict: false,
  },
  {
    name: 'a small Map whose rows read another pod',
    seed: 302,
    kind: 'Map',
    startSize: 8,
    stepCount: 250,
    readsOutsidePod: true,
    isStrict: false,
  },
  {
    name: 'a small Map in <StrictMode>',
    seed: 303,
    kind: 'Map',
    startSize: 8,
    stepCount: 200,
    readsOutsidePod: true,
    isStrict: true,
  },
  {
    name: 'a large Map',
    seed: 304,
    kind: 'Map',
    startSize: 600,
    stepCount: 40,
    readsOutsidePod: false,
    isStrict: false,
  },
  {
    name: 'a Map written to in a timer',
    seed: 305,
    kind: 'Map',
    startSize: 30,
    stepCount: 60,
    readsOutsidePod: true,
    isStrict: false,
    writesIn: 'timer',
  },
  {
    name: 'a Map written to in a transition',
    seed: 306,
    kind: 'Map',
    startSize: 30,
    stepCount: 60,
    readsOutsidePod: false,
    isStrict: false,
    writesIn: 'transition',
  },
  {
    name: 'a small Set',
    seed: 311,
    kind: 'Set',
    startSize: 8,
    stepCount: 250,
    readsOutsidePod: false,
    isStrict: false,
  },
  {
    name: 'a small Set whose rows read another pod',
    seed: 312,
    kind: 'Set',
    startSize: 8,
    stepCount: 250,
    readsOutsidePod: true,
    isStrict: true,
  },
  {
    name: 'a large Set',
    seed: 313,
    kind: 'Set',
    startSize: 600,
    stepCount: 40,
    readsOutsidePod: false,
    isStrict: false,
  },
  {
    name: 'a Set written to in a timer',
    seed: 314,
    kind: 'Set',
    startSize: 30,
    stepCount: 60,
    readsOutsidePod: true,
    isStrict: false,
    writesIn: 'timer',
  },
  {
    name: 'a computed Map',
    seed: 321,
    kind: 'Map',
    startSize: 8,
    stepCount: 250,
    readsOutsidePod: false,
    isStrict: false,
    isComputed: true,
  },
  {
    name: 'a computed Map whose rows read another pod, in <StrictMode>',
    seed: 322,
    kind: 'Map',
    startSize: 8,
    stepCount: 200,
    readsOutsidePod: true,
    isStrict: true,
    isComputed: true,
  },
  {
    name: 'a large computed Map',
    seed: 323,
    kind: 'Map',
    startSize: 600,
    stepCount: 40,
    readsOutsidePod: false,
    isStrict: false,
    isComputed: true,
  },
  {
    name: 'a computed Map written to in a timer',
    seed: 324,
    kind: 'Map',
    startSize: 30,
    stepCount: 60,
    readsOutsidePod: true,
    isStrict: false,
    writesIn: 'timer',
    isComputed: true,
  },
  {
    name: 'a computed Map written to in a transition',
    seed: 325,
    kind: 'Map',
    startSize: 30,
    stepCount: 60,
    readsOutsidePod: false,
    isStrict: false,
    writesIn: 'transition',
    isComputed: true,
  },
  {
    name: 'a computed Set',
    seed: 331,
    kind: 'Set',
    startSize: 8,
    stepCount: 250,
    readsOutsidePod: true,
    isStrict: false,
    isComputed: true,
  },
  {
    name: 'a large computed Set',
    seed: 332,
    kind: 'Set',
    startSize: 600,
    stepCount: 40,
    readsOutsidePod: false,
    isStrict: false,
    isComputed: true,
  },
];

describe('<Satellite.Each> over a Map or a Set under random writes', () => {
  afterEach(() => {
    cleanup();
    restorePods();
  });

  const variants = VARIANTS.filter(
    (variant) => variant.writesIn !== 'transition' || hasTransitions,
  );

  it.each(variants)('shows the entries of the model after every step: $name', async (variant) => {
    const random = createRandom(variant.seed * 7919);
    const actionCounts: Record<string, number> = {};
    /**
     * The keys of the step under way that left and came back in one launch: their entry
     * was `undefined` in between, so their row renders once (it keeps its DOM node and
     * its state: the key is its, and so is the row).
     */
    const keysTakenOutAndBack = new Set<string>();
    /** The writes of the step under way, named in every expectation. */
    let stepActions: string[] = [];
    const count = (action: string): void => {
      actionCounts[action] = (actionCounts[action] ?? 0) + 1;
      stepActions.push(action);
    };
    let nextKey = 0;
    const newKey = (): string => {
      nextKey += 1;
      return `k${nextKey}`;
    };
    const isMap = variant.kind === 'Map';

    // The model: the keys in their order, and each key's value (a Set's member is its key)
    let model = new Map<string, Row>();
    for (let index = 0; index < variant.startSize; index += 1) {
      const key = newKey();
      model.set(key, { label: `row ${key}` });
    }
    let marker = 'a';
    const map$ = pod(new Map(model));
    const set$ = pod(new Set(model.keys()));
    // (The pods may hold `null` for a moment: a step takes the collection away and back)
    const nullableMap$ = map$ as unknown as Pod<Map<string, Row> | null>;
    const nullableSet$ = set$ as unknown as Pod<Set<string> | null>;
    const marker$ = pod(marker);
    // What the list shows: the pod written to, or a computed copy of it
    const copyOrNull = <Collection,>(
      collection: Collection | null,
      copy: (from: Collection) => Collection,
    ) => (collection === null ? null : copy(collection));
    const shownMap$: ReadonlyPod<Map<string, Row>> = variant.isComputed
      ? (pod(() => copyOrNull(nullableMap$.get(), (from) => new Map(from))) as ReadonlyPod<
          Map<string, Row>
        >)
      : map$;
    const shownSet$: ReadonlyPod<Set<string>> = variant.isComputed
      ? (pod(() => copyOrNull(nullableSet$.get(), (from) => new Set(from))) as ReadonlyPod<
          Set<string>
        >)
      : set$;

    const textOf = (key: string): string =>
      `${key} ${isMap ? (model.get(key) as Row).label : key}${variant.readsOutsidePod ? ` ${marker}` : ''}`;

    /** How often the row of each key rendered during the step under way. */
    const rowRenders = new Map<string, number>();
    const countRender = (key: string): void => {
      rowRenders.set(key, (rowRenders.get(key) ?? 0) + 1);
    };
    const renderEntry = (entry$: ReadonlyPod<Row>, key: string) => {
      countRender(key);
      return (
        <li data-key={key}>
          {key} {entry$.label.get()}
          {variant.readsOutsidePod ? ` ${marker$.get()}` : ''}
        </li>
      );
    };
    const renderMember = (member$: ReadonlyPod<string>, member: string) => {
      countRender(member);
      return (
        <li data-key={member}>
          {member} {member$.get()}
          {variant.readsOutsidePod ? ` ${marker$.get()}` : ''}
        </li>
      );
    };
    function Size() {
      return <p>{usePodValue(() => (isMap ? map$.get()?.size : set$.get()?.size) ?? 0)}</p>;
    }
    let parentRenders = 0;
    function Parent() {
      parentRenders += 1;
      return (
        <div>
          <Size />
          <ul>
            {isMap ? (
              <Satellite.Each pod={shownMap$}>{renderEntry}</Satellite.Each>
            ) : (
              <Satellite.Each pod={shownSet$}>{renderMember}</Satellite.Each>
            )}
          </ul>
        </div>
      );
    }
    const { container, unmount } = render(
      variant.isStrict ? (
        <StrictMode>
          <Parent />
        </StrictMode>
      ) : (
        <Parent />
      ),
    );
    const parentRendersAtStart = parentRenders;

    const readElements = (): HTMLLIElement[] => Array.from(container.querySelectorAll('li'));
    const readElementsByKey = (): Map<string, HTMLLIElement> =>
      new Map(readElements().map((element) => [element.dataset.key as string, element]));

    /** Writes the model's whole value to the pod, as a new `Map` or `Set`. */
    const writeWhole = (): void => {
      if (isMap) {
        map$.set(new Map(model));
      } else {
        set$.set(new Set(model.keys()));
      }
    };
    const pickKey = (): string => [...model.keys()][random(model.size)] as string;

    /** One random write, made on the pods and on the model. */
    function writeSomething(): void {
      const action = random(12);
      const size = model.size;
      if (action === 0 && size > 0 && isMap) {
        count('one field');
        const key = pickKey();
        const label = `label ${random(1000)}`;
        map$.get(key).label.set(label);
        model.set(key, { label });
      } else if (action === 1 && size > 0 && isMap) {
        count('one value replaced');
        const key = pickKey();
        const value = { label: `new ${random(1000)}` };
        map$.set(key, value);
        model.set(key, { ...value });
      } else if (action === 2) {
        count('key added');
        const key = newKey();
        if (isMap) {
          const value = { label: `row ${key}` };
          if (random(2) === 0) {
            map$.set(key, value);
          } else {
            // Through the pod of a key that is not there yet
            map$.get(key).set(value);
          }
          model.set(key, { ...value });
        } else {
          set$.add(key);
          model.set(key, { label: key });
        }
      } else if (action === 3 && size > 0) {
        count('key deleted');
        const key = pickKey();
        if (isMap) {
          map$.delete(key);
        } else {
          set$.delete(key);
        }
        model.delete(key);
      } else if (action === 4 && size > 0) {
        count('to the end');
        // Taken out and put back: the key moves to the end
        const key = pickKey();
        const value = model.get(key) as Row;
        keysTakenOutAndBack.add(key);
        launchPods(() => {
          if (isMap) {
            const current = map$.peek()?.get(key) as Row;
            map$.delete(key);
            map$.set(key, current);
          } else {
            set$.delete(key);
            set$.add(key);
          }
        });
        model.delete(key);
        model.set(key, value);
      } else if (action === 5 && size > 1) {
        count('new order');
        const keys = [...model.keys()];
        for (let index = keys.length - 1; index > 0; index -= 1) {
          const other = random(index + 1);
          [keys[index], keys[other]] = [keys[other] as string, keys[index] as string];
        }
        if (isMap) {
          const current = map$.peek() as Map<string, Row>;
          map$.set(new Map(keys.map((key) => [key, current.get(key) as Row])));
        } else {
          set$.set(new Set(keys));
        }
        model = new Map(keys.map((key) => [key, model.get(key) as Row]));
      } else if (action === 6 && size > 0) {
        count('filter');
        const modulus = 2 + random(4);
        const kept = [...model.keys()].filter((key) => Number(key.slice(1)) % modulus !== 0);
        if (isMap) {
          const current = map$.peek() as Map<string, Row>;
          map$.set(new Map(kept.map((key) => [key, current.get(key) as Row])));
        } else {
          set$.set(new Set(kept));
        }
        model = new Map(kept.map((key) => [key, model.get(key) as Row]));
      } else if (action === 7 && size > 0 && isMap) {
        count('same entries as new objects');
        const changedKey = pickKey();
        const label = `fetched ${random(1000)}`;
        model.set(changedKey, { label });
        map$.set(new Map([...model].map(([key, value]) => [key, { ...value }])));
      } else if (action === 8 && random(4) === 0) {
        count('clear');
        if (isMap) {
          map$.clear();
        } else {
          set$.clear();
        }
        model = new Map();
      } else if (action === 9 && random(5) === 0) {
        count('null and back');
        model.forEach((_value, key) => keysTakenOutAndBack.add(key));
        launchPods(() => {
          if (isMap) {
            nullableMap$.set(null);
          } else {
            nullableSet$.set(null);
          }
          writeWhole();
        });
      } else if (action === 10) {
        count('outside pod');
        marker = `m${random(1000)}`;
        marker$.set(marker);
      } else if (action === 11 && size === 0) {
        count('fill');
        for (let index = 0; index < variant.startSize; index += 1) {
          const key = newKey();
          model.set(key, { label: `row ${key}` });
        }
        writeWhole();
      }
    }

    for (let step = 0; step < variant.stepCount; step += 1) {
      stepActions = [];
      keysTakenOutAndBack.clear();
      let where = `seed ${variant.seed} step ${step}`;
      const elementsBefore = readElementsByKey();
      const valuesBefore = isMap ? new Map(map$.peek() ?? []) : undefined;
      const keysBefore = new Set(model.keys());
      const markerBefore = marker;
      rowRenders.clear();

      const writeCount = 1 + random(3);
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
        act(writeAll);
      } else {
        const environment = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
        environment.IS_REACT_ACT_ENVIRONMENT = false;
        try {
          if (variant.writesIn === 'timer') {
            setTimeout(writeAll, 0);
          } else {
            React.startTransition(writeAll);
          }
          await settle();
        } finally {
          environment.IS_REACT_ACT_ENVIRONMENT = true;
        }
      }

      where += ` (${stepActions.join(', ')})`;
      const elements = readElements();
      expect(
        elements.map((element) => element.textContent),
        where,
      ).toEqual([...model.keys()].map(textOf));
      expect(container.querySelector('p')?.textContent, `${where}: the size`).toBe(
        String(model.size),
      );
      // A row whose key stayed is the element it was: React moved it, at most (also when
      // the key left and came back within the step's launch)
      for (const element of elements) {
        const key = element.dataset.key as string;
        if (keysBefore.has(key)) {
          expect(element === elementsBefore.get(key), `${where}: the element of row ${key}`).toBe(
            true,
          );
        }
      }
      // A row whose entry is the very value it was, and read nothing else that changed,
      // does not render
      if (marker === markerBefore && !variant.isStrict) {
        for (const key of model.keys()) {
          const isSameValue = isMap
            ? valuesBefore?.get(key) === map$.peek()?.get(key)
            : keysBefore.has(key);
          if (
            isSameValue &&
            keysBefore.has(key) &&
            !keysTakenOutAndBack.has(key) &&
            elementsBefore.get(key) === readElementsByKey().get(key)
          ) {
            expect(rowRenders.get(key) ?? 0, `${where}: renders of row ${key}`).toBe(0);
          }
        }
      }
      if (!variant.isStrict) {
        for (const [key, renders] of rowRenders) {
          expect(renders, `${where}: renders of row ${key}`).toBeLessThanOrEqual(
            variant.writesIn === 'transition' ? 2 : 1,
          );
        }
      }
      expect(parentRenders, `${where}: the parent`).toBe(parentRendersAtStart);
    }

    // Every kind of write took part
    const kinds = isMap
      ? [
          'one field',
          'one value replaced',
          'key added',
          'key deleted',
          'to the end',
          'new order',
          'filter',
          'same entries as new objects',
          'outside pod',
        ]
      : ['key added', 'key deleted', 'to the end', 'new order', 'filter', 'outside pod'];
    for (const action of kinds) {
      expect(actionCounts[action] ?? 0, `"${action}" writes`).toBeGreaterThan(0);
    }

    // Unmounted, the list leaves no subscriber behind: on the collection, an entry, or outside
    const shown$ = isMap ? shownMap$ : shownSet$;
    const entryNodes = [...(getPodNode(shown$).namedChildren?.values() ?? [])];
    unmount();
    expect(countSubscribers(shown$)).toBe(0);
    expect(countSubscribers(isMap ? map$ : set$)).toBe(0);
    expect(countSubscribers(marker$)).toBe(0);
    for (const entryNode of entryNodes) {
      expect(entryNode.subscribers, `the entry ${String(entryNode.keyInParent)}`).toBeUndefined();
    }
  });
});
