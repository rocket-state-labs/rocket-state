import { afterEach, describe, expect, it } from 'vitest';
import { launchPods, persist, pod, restorePods } from '../src';

/**
 * A persisted list written in loops, each write a launch of its own (so later writes
 * change the copy the first one made, in place), with a storage that answers at once
 * and one that answers later: storage ends with what the pod holds, never behind it.
 */
afterEach(() => {
  restorePods();
});

function createStorage(isAsync: boolean) {
  const stored = new Map<string, string>();
  const writes: string[] = [];
  return {
    stored,
    writes,
    getItem: (key: string) =>
      isAsync ? Promise.resolve(stored.get(key) ?? null) : (stored.get(key) ?? null),
    setItem: (key: string, text: string) => {
      writes.push(text);
      if (!isAsync) {
        stored.set(key, text);
        return undefined;
      }
      return new Promise<void>((resolve) =>
        setTimeout(() => {
          stored.set(key, text);
          resolve();
        }, 0),
      );
    },
  };
}

async function settle(): Promise<void> {
  for (let turn = 0; turn < 20; turn += 1) {
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
}

describe.each([false, true])('a persisted list (storage answers later: %s)', (isAsync) => {
  it('ends with storage holding what the pod holds after pushes, item writes and a reset', async () => {
    const storage = createStorage(isAsync);
    const list$ = pod<Array<{ id: number; label: string }>>([], {
      persist: persist({ key: 'rows', storage }),
    });
    await settle();
    for (let index = 0; index < 20; index += 1) {
      list$.push({ id: index, label: `row ${index}` });
    }
    list$[3].label.set('three');
    launchPods(() => {
      list$.push({ id: 100, label: 'in a launch' });
      list$[0].label.set('zero');
    });
    await settle();
    expect(JSON.parse(storage.stored.get('rows') as string)).toEqual(list$.peek());
    list$.reset();
    list$.push({ id: 7, label: 'after reset' });
    list$.push({ id: 8, label: 'after reset' });
    await settle();
    expect(JSON.parse(storage.stored.get('rows') as string)).toEqual(list$.peek());
  });
});
