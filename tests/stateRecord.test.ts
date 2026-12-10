import { afterEach, describe, expect, it, vi } from 'vitest';
import { launchPods, pod } from '../src';
import type { ComputedPodNode } from '../src/computed';
import { getPodNode } from '../src/handle';
import { copyOfComputedList } from '../src/react/computedList';
import { holdStateRecord, startStateRecord } from '../src/stateRecord';
import { readAsOf, releaseStateRecord, stateRecord, writeUnrecorded } from '../src/tracking';

/**
 * The record a hydrating page keeps of the state (`src/react/hydration.ts`): started
 * at one moment, it lets a read answer with what a pod held then, whatever was
 * written since. These tests start one by hand.
 */
describe('a record of the state as it was at one moment', () => {
  afterEach(() => {
    // No record is left for the next test: without `WeakRef`, a release ends it
    vi.stubGlobal('WeakRef', undefined);
    releaseStateRecord();
    vi.unstubAllGlobals();
  });

  it('reads a pod as it was when the record was started, and as it is now outside of it', () => {
    const cart$ = pod({ owner: 'Ada', items: 2 });
    const record = startStateRecord();

    cart$.owner.set('Grace');
    cart$.items.set(5);

    expect(readAsOf(record, () => cart$.get())).toEqual({ owner: 'Ada', items: 2 });
    expect(readAsOf(record, () => cart$.owner.peek())).toBe('Ada');
    expect(cart$.get()).toEqual({ owner: 'Grace', items: 5 });
  });

  it('says that nothing was written until a pod is', () => {
    const count$ = pod(0);
    const record = startStateRecord();
    expect(record.hasRecordedChange).toBe(false);

    count$.set(1);

    expect(record.hasRecordedChange).toBe(true);
  });

  it('reads a pod that was not written since as it is', () => {
    const untouched$ = pod({ theme: 'light' });
    const changed$ = pod(1);
    const record = startStateRecord();

    changed$.set(2);

    expect(readAsOf(record, () => untouched$.theme.get())).toBe('light');
  });

  it('keeps the value of the moment it was started, not of an earlier write of the same launch', () => {
    const list$ = pod({ rows: [{ done: false }, { done: false }] });
    let record = startStateRecord();

    launchPods(() => {
      list$.rows[0].done.set(true);
      // Started in the middle of a launch: the copy that launch has made is the
      // value of this moment, and must not take the write that follows
      record = startStateRecord();
      list$.rows[1].done.set(true);
    });

    expect(readAsOf(record, () => list$.rows.get())).toEqual([{ done: true }, { done: false }]);
    expect(list$.rows.get()).toEqual([{ done: true }, { done: true }]);
  });

  it('works a computed pod out from its sources as they were', () => {
    const price$ = pod(10);
    const quantity$ = pod(2);
    const total$ = pod(() => price$.get() * quantity$.get());
    expect(total$.get()).toBe(20);
    const record = startStateRecord();

    quantity$.set(5);

    expect(readAsOf(record, () => total$.get())).toBe(20);
    expect(readAsOf(record, () => total$.peek())).toBe(20);
    expect(total$.get()).toBe(50);
  });

  describe('the pod of a list item, which follows its item', () => {
    const createRows = () =>
      pod([
        { id: 'a', title: 'First' },
        { id: 'b', title: 'Second' },
        { id: 'c', title: 'Third' },
      ]);

    it('reads what it held then when its item has moved up since', () => {
      const rows$ = createRows();
      const third$ = rows$[2];
      const record = startStateRecord();

      rows$.remove((row) => row.id === 'a');
      third$.title.set('Third, edited');

      expect(rows$[1]).toBe(third$);
      expect(readAsOf(record, () => third$.title.get())).toBe('Third');
      expect(readAsOf(record, () => third$.get())).toEqual({ id: 'c', title: 'Third' });
    });

    it('reads what it held then when its item has left the list since', () => {
      const rows$ = createRows();
      const first$ = rows$[0];
      const record = startStateRecord();

      rows$.remove((row) => row.id === 'a');

      expect(first$.peek()).toBeUndefined();
      expect(readAsOf(record, () => first$.title.get())).toBe('First');
    });

    it('reads what it held then when the list was emptied and filled again', () => {
      const rows$ = createRows();
      const second$ = rows$[1];
      const record = startStateRecord();

      rows$.set([]);
      rows$.set([{ id: 'z', title: 'Another' }]);

      expect(readAsOf(record, () => second$.title.get())).toBe('Second');
    });

    it('reads a position asked for since by what was at that position then', () => {
      const rows$ = createRows();
      const record = startStateRecord();

      rows$.remove((row) => row.id === 'a');

      // (No pod existed for the first row; this one is made now, for the position)
      expect(readAsOf(record, () => rows$[0].title.get())).toBe('First');
      expect(rows$[0].title.get()).toBe('Second');
    });

    it('reads a position by what was there then, also when the pod of a later row has moved into it', () => {
      const rows$ = createRows();
      const second$ = rows$[1];
      const record = startStateRecord();

      rows$.remove((row) => row.id === 'a');
      rows$[0].title.set('Second, edited');

      // By position, `rows$[0]` is the pod of the row that was second then
      expect(rows$[0]).toBe(second$);
      // ...and as the state was, the first row was "First"
      expect(readAsOf(record, () => rows$[0].title.get())).toBe('First');
      expect(readAsOf(record, () => rows$[1].title.get())).toBe('Second');
      expect(readAsOf(record, () => rows$[2].title.get())).toBe('Third');
      // A pod that is held follows its row, as before
      expect(readAsOf(record, () => second$.title.get())).toBe('Second');
      // And nothing of that is kept: a position is the pod of now again afterwards
      expect(rows$[0]).toBe(second$);
      expect(rows$[0].title.get()).toBe('Second, edited');
    });

    it('reads the length the list had then', () => {
      const rows$ = createRows();
      const record = startStateRecord();

      rows$.push({ id: 'd', title: 'Fourth' });

      expect(readAsOf(record, () => rows$.length.get())).toBe(3);
    });

    it('keeps the first arrangement it noted when the list is resized a second time', () => {
      const rows$ = createRows();
      const second$ = rows$[1];
      const record = startStateRecord();

      rows$.remove((row) => row.id === 'a');
      rows$.remove((row) => row.id === 'c');

      expect(readAsOf(record, () => second$.title.get())).toBe('Second');
    });
  });

  describe('a computed pod with a comparator', () => {
    it('gives the value it held then when the comparator had refused the next one', () => {
      const queue$ = pod('Triage');
      const sticky$ = pod(
        () => queue$.get(),
        (nextQueue: string) => nextQueue === 'Triage',
      );
      expect(sticky$.get()).toBe('Triage');
      queue$.set('Escalating');
      expect(sticky$.get()).toBe('Triage');
      const record = startStateRecord();

      queue$.set('Support');

      expect(readAsOf(record, () => sticky$.get())).toBe('Triage');
      expect(sticky$.get()).toBe('Triage');
    });

    it('gives the value it held then when it has taken another one since', () => {
      const count$ = pod(1);
      const even$ = pod(
        () => count$.get(),
        (nextCount: number) => nextCount % 2 === 0,
      );
      count$.set(2);
      expect(even$.get()).toBe(2);
      count$.set(3);
      const record = startStateRecord();

      count$.set(4);
      expect(even$.get()).toBe(4);
      count$.set(6);
      expect(even$.get()).toBe(6);

      // Then: the source held 3, which the comparator refuses, so the pod gave 2
      expect(readAsOf(record, () => even$.get())).toBe(2);
    });

    it('gives its first value when it had none then', () => {
      const count$ = pod(3);
      const even$ = pod(
        () => count$.get(),
        (nextCount: number) => nextCount % 2 === 0,
      );
      const record = startStateRecord();

      count$.set(5);
      expect(even$.get()).toBe(5);
      count$.set(7);

      // (A first value is taken whatever the comparator says)
      expect(readAsOf(record, () => even$.get())).toBe(3);
    });
  });

  describe('the pod of a field whose kind has changed since', () => {
    it('reaches the fields of the object a pod held then, when it holds a string now', () => {
      const selection$ = pod<{ entry: { queue: string } | string }>({ entry: { queue: 'Triage' } });
      const record = startStateRecord();

      selection$.set({ entry: 'closed' });

      // (No pod was asked for the field before: it is made now, while it holds a string)
      const queueThen = readAsOf(record, () => {
        const entry$ = selection$.entry as unknown as { queue: { get(): unknown } };
        return entry$.queue.get();
      });
      expect(queueThen).toBe('Triage');
    });

    it('is the same pod as of then and as of now', () => {
      const selection$ = pod<{ entry: { queue: string } | string }>({ entry: { queue: 'Triage' } });
      const record = startStateRecord();
      selection$.set({ entry: 'closed' });

      const entryThen = readAsOf(record, () => selection$.entry);

      expect(selection$.entry).toBe(entryThen);
      expect(selection$.entry.get()).toBe('closed');
      expect(readAsOf(record, () => selection$.entry.get())).toEqual({ queue: 'Triage' });
    });

    it('reads the string a pod held then, when it holds an object now', () => {
      const selection$ = pod<{ entry: { queue: string } | string }>({ entry: 'closed' });
      const record = startStateRecord();

      selection$.set({ entry: { queue: 'Support' } });

      expect(readAsOf(record, () => selection$.entry.get())).toBe('closed');
      expect(selection$.entry.get()).toEqual({ queue: 'Support' });
    });

    it('is the pod itself for a string, as always, when the field held a string then too', () => {
      const ticket$ = pod({ queue: 'Triage' });
      const record = startStateRecord();

      ticket$.set({ queue: 'Support' });

      const queueThen$ = readAsOf(record, () => ticket$.queue);
      expect(readAsOf(record, () => queueThen$.get())).toBe('Triage');
      expect(ticket$.queue.get()).toBe('Support');
      // (The node's own field: through a Proxy, `version` would be a child pod)
      expect(typeof (queueThen$ as unknown as { version: unknown }).version).toBe('number');
    });
  });

  describe('the names `push` and `remove`, which are methods of a list and fields of an object', () => {
    type Entry = { queue: string; remove: string; push: string } | string[] | null;
    type EntryHandle = { remove: { get(): unknown }; push: { get(): unknown } };
    const openEntry = { queue: 'Triage', remove: 'Triage', push: 'Escalate' };

    it('are the fields of the object a pod held then, when it holds a list now', () => {
      const selection$ = pod<{ entry: Entry }>({ entry: openEntry });
      const record = startStateRecord();

      selection$.set({ entry: ['Archived ticket'] });

      const fieldsThen = readAsOf(record, () => {
        const entry$ = selection$.entry as unknown as EntryHandle;
        return [entry$.remove.get(), entry$.push.get()];
      });
      expect(fieldsThen).toEqual(['Triage', 'Escalate']);
    });

    it('are the fields of the object a pod held then, when it holds null now', () => {
      const selection$ = pod<{ entry: Entry }>({ entry: openEntry });
      const record = startStateRecord();

      selection$.set({ entry: null });

      const removeThen = readAsOf(record, () => {
        const entry$ = selection$.entry as unknown as EntryHandle;
        return entry$.remove.get();
      });
      expect(removeThen).toBe('Triage');
    });

    it('are the fields of the object a read-only view held then, when it holds a list now', () => {
      const selection$ = pod<{ entry: Entry }>({ entry: openEntry });
      const selectionView$ = selection$.readonly();
      const record = startStateRecord();

      selection$.set({ entry: ['Archived ticket'] });

      const removeThen = readAsOf(record, () => {
        const entry$ = selectionView$.entry as unknown as EntryHandle;
        return entry$.remove.get();
      });
      expect(removeThen).toBe('Triage');
    });

    it('are the methods of the list a pod held then, when it holds an object now', () => {
      const selection$ = pod<{ entry: Entry }>({ entry: ['Archived ticket'] });
      const record = startStateRecord();

      selection$.set({ entry: openEntry });

      const kindsThen = readAsOf(record, () => {
        const entry$ = selection$.entry as unknown as Record<string, unknown>;
        return [typeof entry$.remove, typeof entry$.push];
      });
      expect(kindsThen).toEqual(['function', 'function']);
    });

    it('are absent from a read-only view of the list it held then, when it holds an object now', () => {
      const selection$ = pod<{ entry: Entry }>({ entry: ['Archived ticket'] });
      const selectionView$ = selection$.readonly();
      const record = startStateRecord();

      selection$.set({ entry: openEntry });

      const pushThen = readAsOf(record, () => {
        return (selectionView$.entry as unknown as Record<string, unknown>).push;
      });
      expect(pushThen).toBeUndefined();
      expect((selectionView$.entry as unknown as EntryHandle).push.get()).toBe('Escalate');
    });

    it('leave a position read as of then to the list it was, when it holds an object now', () => {
      const selection$ = pod<{ entry: unknown }>({ entry: ['Archived ticket', 'Spam'] });
      const entry$ = selection$.entry as unknown as Record<number, { get(): unknown }>;
      void entry$[1];
      const record = startStateRecord();

      selection$.set({ entry: openEntry });

      expect(readAsOf(record, () => [entry$[0].get(), entry$[1].get()])).toEqual([
        'Archived ticket',
        'Spam',
      ]);
    });

    it('are the methods of a list now, outside of a read as of then', () => {
      const selection$ = pod<{ entry: Entry }>({ entry: openEntry });
      startStateRecord();

      selection$.set({ entry: ['Archived ticket'] });

      expect(typeof (selection$.entry as unknown as Record<string, unknown>).remove).toBe(
        'function',
      );
    });

    it('are fields of a computed pod, as of then as of now', () => {
      const selection$ = pod<{ entry: Entry }>({ entry: openEntry });
      const entry$ = pod(() => selection$.entry.get());
      const record = startStateRecord();

      selection$.set({ entry: ['Archived ticket'] });

      const removeThen = readAsOf(record, () => {
        return (entry$ as unknown as EntryHandle).remove.get();
      });
      expect(removeThen).toBe('Triage');
      expect((entry$ as unknown as EntryHandle).remove.get()).toBeUndefined();
    });
  });

  it('is held only weakly once released, and still notes the writes that follow', () => {
    const count$ = pod(0);
    const record = startStateRecord();

    releaseStateRecord();
    count$.set(1);

    expect(stateRecord).toBeInstanceOf(WeakRef);
    expect(stateRecord?.deref()).toBe(record);
    expect(readAsOf(record, () => count$.get())).toBe(0);
  });

  it('is held strongly again by holding it, and not started anew', () => {
    const record = startStateRecord();
    releaseStateRecord();

    holdStateRecord();

    expect(stateRecord).toBe(record);
  });

  it('notes nothing once the garbage collector has taken it, and is started anew when held', () => {
    const count$ = pod(0);
    const record = startStateRecord();
    // A reference whose target the garbage collector has taken
    vi.stubGlobal(
      'WeakRef',
      class {
        deref(): undefined {
          return undefined;
        }
      },
    );
    try {
      releaseStateRecord();
    } finally {
      vi.unstubAllGlobals();
    }

    count$.set(1);

    expect(stateRecord?.deref()).toBeUndefined();
    expect(record.hasRecordedChange).toBe(false);
    holdStateRecord();
    expect(stateRecord).not.toBe(record);
    expect(stateRecord?.deref()).toBe(stateRecord);
  });

  it('is ended at once when released in an engine without WeakRef', () => {
    const count$ = pod(0);
    const record = startStateRecord();
    vi.stubGlobal('WeakRef', undefined);
    try {
      releaseStateRecord();
    } finally {
      vi.unstubAllGlobals();
    }

    count$.set(1);

    expect(stateRecord).toBeUndefined();
    expect(record.hasRecordedChange).toBe(false);
  });

  it('releases nothing when none is kept', () => {
    releaseStateRecord();

    expect(stateRecord).toBeUndefined();
  });

  it('notes nothing of a write that is made unrecorded', () => {
    const state$ = pod({ isLoading: false });
    const record = startStateRecord();

    writeUnrecorded(() => state$.isLoading.set(true));

    expect(record.hasRecordedChange).toBe(false);
    expect(readAsOf(record, () => state$.isLoading.get())).toBe(true);
  });

  it('goes on recording after an unrecorded write that threw', () => {
    const count$ = pod(0);
    const record = startStateRecord();

    expect(() =>
      writeUnrecorded(() => {
        throw new Error('failed');
      }),
    ).toThrow('failed');
    count$.set(1);

    expect(readAsOf(record, () => count$.get())).toBe(0);
  });

  it('answers with the values of now again once the reading is over, also when it threw', () => {
    const count$ = pod(0);
    const record = startStateRecord();
    count$.set(1);

    expect(() =>
      readAsOf(record, () => {
        throw new Error('failed');
      }),
    ).toThrow('failed');

    expect(count$.get()).toBe(1);
  });

  it('says that nothing was written when only the copy of a computed list caught up, after a write made before it started', () => {
    type Task = { id: number; done: boolean };
    const write: Task = { id: 1, done: false };
    const test: Task = { id: 2, done: false };
    const ship: Task = { id: 3, done: false };
    const tasks$ = pod<Task[]>([write, test, ship]);
    const openTasks$ = pod(() => tasks$.get().filter((task) => !task.done));
    const computedNode = getPodNode(openTasks$) as ComputedPodNode<unknown>;
    const copy = copyOfComputedList(computedNode);
    [0, 1, 2].forEach((index) => copy.getChild(index));
    tasks$.set([{ ...write, done: true }, test, ship]);
    const record = startStateRecord();

    // A list's component brings the copy up to date as it renders: its row pods move
    copyOfComputedList(computedNode);

    // (The copy is no state: the computed list is what it was when the record started)
    expect(record.hasRecordedChange).toBe(false);
    expect(readAsOf(record, () => copy.getChild(0).peek())).toBe(test);
    expect(copy.getChild(0).peek()).toBe(test);
  });
});
