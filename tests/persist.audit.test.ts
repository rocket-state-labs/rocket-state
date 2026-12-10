import { afterEach, describe, expect, it } from 'vitest';
import {
  launchPods,
  liftoff,
  pod,
  persist,
  restorePods,
  type Pod,
  type StorageAdapter,
} from '../src';

/** Lets every pending promise callback and timer of zero run. */
const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

/** A promise with the functions that settle it. */
function deferred<T>() {
  let resolve: (value: T) => void = () => {};
  let reject: (reason: unknown) => void = () => {};
  const promise = new Promise<T>((resolvePromise, rejectPromise) => {
    resolve = resolvePromise;
    reject = rejectPromise;
  });
  return { promise, resolve, reject };
}

/** A storage whose writes stay pending until the test ends each of them. */
function createSlowWrites(storedValue: string | null = null) {
  const written: string[] = [];
  const endings: Array<(hasWritten: boolean) => void> = [];
  let disk = storedValue;
  const storage: StorageAdapter = {
    getItem: () => disk,
    setItem: (_key, value) => {
      written.push(value);
      return new Promise<void>((resolve, reject) => {
        endings.push((hasWritten) => {
          if (!hasWritten) {
            reject(new Error('Storage transaction aborted'));
            return;
          }
          disk = value;
          resolve();
        });
      });
    },
  };
  return { storage, written, endings, readDisk: () => disk };
}

/** A storage whose one read stays pending until the test lets it answer or fail. */
function createSlowRead(storedValue: string) {
  const read = deferred<string>();
  let disk = storedValue;
  const written: string[] = [];
  const storage: StorageAdapter = {
    getItem: () => read.promise,
    setItem: (_key, value) => {
      written.push(value);
      disk = value;
    },
  };
  return {
    storage,
    written,
    readDisk: () => disk,
    answer: () => read.resolve(disk),
    fail: () => read.reject(new DOMException('The read was aborted', 'AbortError')),
  };
}

/** What a pod given `persist` with `text` stored loads, from a storage that answers at once. */
function load(defaults: unknown, text: string): unknown {
  const storage: StorageAdapter = { getItem: () => text, setItem() {} };
  return pod(defaults, { persist: persist({ key: 'loaded', storage }) }).get();
}

describe('persist: what storage was last given', () => {
  afterEach(() => {
    restorePods();
  });

  it('writes a blank number field once, with a storage that answers later', async () => {
    const written: string[] = [];
    const storage: StorageAdapter = {
      getItem: () => null,
      setItem: (_key, value) => {
        written.push(value);
        return written.length < 8 ? Promise.resolve() : new Promise(() => {});
      },
    };
    const quantity$ = pod(12, { persist: persist({ key: 'quantity', storage }) });

    quantity$.set(Number.NaN);
    await settle();

    expect(written).toEqual(['null']);
  });

  it('writes nothing for a pod created blank that nothing changed', async () => {
    const written: string[] = [];
    const storage: StorageAdapter = {
      getItem: () => null,
      setItem: (_key, value) => {
        written.push(value);
        // (Left pending from the eighth on, so that a loop ends)
        return written.length < 8 ? Promise.resolve() : new Promise(() => {});
      },
    };
    pod(Number.NaN, { persist: persist({ key: 'quantity', storage }) });
    await settle();

    expect(written).toEqual([]);
  });

  it('writes again after a failed write, when the pod went back to the value that failed', async () => {
    const { storage, written, endings, readDisk } = createSlowWrites('"Ada"');
    const workspace$ = pod<string | null>(null, {
      persist: persist({ key: 'workspace', storage }),
    });

    workspace$.reset();
    workspace$.set('checking');
    workspace$.reset();
    endings[0](false);
    await settle();
    endings[1](true);
    await settle();

    expect(written).toEqual(['null', 'null']);
    expect(readDisk()).toBe('null');
  });

  it('does not write again after a write that landed, when the pod went back to its value', async () => {
    const { storage, written, endings } = createSlowWrites('"Ada"');
    const workspace$ = pod<string | null>(null, {
      persist: persist({ key: 'workspace', storage }),
    });

    workspace$.reset();
    workspace$.set('checking');
    workspace$.reset();
    endings[0](true);
    await settle();

    expect(written).toEqual(['null']);
  });

  it('does not write again by itself after a failed write, so a storage that always fails is not written in a loop', async () => {
    const written: string[] = [];
    const storage: StorageAdapter = {
      getItem: () => null,
      setItem: (_key, value) => {
        written.push(value);
        return Promise.reject(new Error('quota exceeded'));
      },
    };
    const count$ = pod(0, { persist: persist({ key: 'count', storage }) });

    count$.set(1);
    await settle();
    await settle();

    expect(written).toEqual(['1']);
  });

  it('writes again after a write that failed at once, when its own setItem put the pod back', () => {
    const written: string[] = [];
    let disk = '"Ada"';
    const storage: StorageAdapter = {
      getItem: () => disk,
      setItem(_key, value) {
        written.push(value);
        if (written.length > 1) {
          disk = value;
          return;
        }
        workspace$.set('checking');
        workspace$.reset();
        throw new Error('Storage adapter refused the save');
      },
    };
    const workspace$ = pod<string | null>(null, {
      persist: persist({ key: 'workspace', storage }),
    });

    workspace$.reset();

    expect(written).toEqual(['null', 'null']);
    expect(disk).toBe('null');
  });
});

describe('persist: a reset made while a value is written', () => {
  afterEach(() => {
    restorePods();
  });

  const createExport = (reset: () => void) => ({
    toJSON() {
      // The export finds the account expired, and resets it as it is turned into text
      reset();
      return 'review export';
    },
  });

  /** A storage whose first write ends when `endFirstWrite` is called, and the others at once. */
  function createSlowFirstWrite(storedValue: string) {
    const first = deferred<void>();
    const written: string[] = [];
    let disk = storedValue;
    const storage: StorageAdapter = {
      getItem: () => disk,
      setItem(_key, value) {
        written.push(value);
        if (written.length === 1) {
          return first.promise.then(() => void (disk = value));
        }
        disk = value;
      },
    };
    return { storage, written, readDisk: () => disk, first };
  }

  it('stores a reset that a toJSON() makes in a write that waited for another', async () => {
    const { storage, readDisk, first } = createSlowFirstWrite(
      '{"account":"Ada","form":"old draft"}',
    );
    const workspace$ = pod<{ account: string | null; form: unknown }>(
      { account: null, form: '' },
      { persist: persist({ key: 'workspace', storage }) },
    );

    workspace$.form.set('draft saving');
    workspace$.form.set(createExport(() => restorePods({ only: [workspace$.account] })));
    first.resolve();
    await settle();

    expect(workspace$.account.get()).toBeNull();
    expect(JSON.parse(readDisk())).toEqual({ account: null, form: 'review export' });
  });

  it('stores such a reset also when every write answers later', async () => {
    const { storage, written, endings, readDisk } = createSlowWrites(
      '{"account":"Ada","form":"old draft"}',
    );
    const workspace$ = pod<{ account: string | null; form: unknown }>(
      { account: null, form: '' },
      { persist: persist({ key: 'workspace', storage }) },
    );

    workspace$.form.set('draft saving');
    workspace$.form.set(createExport(() => restorePods({ only: [workspace$.account] })));
    for (const index of [0, 1, 2]) {
      endings[index](true);
      await settle();
    }

    expect(JSON.parse(readDisk() as string)).toEqual({ account: null, form: 'review export' });
    expect(written).toHaveLength(3);
  });

  it('stores a reset that a toJSON() makes in a write that a failed one owed', async () => {
    const { storage, readDisk, first } = createSlowFirstWrite(
      '{"account":"Ada","form":"old draft"}',
    );
    const workspace$ = pod<{ account: string | null; form: unknown }>(
      { account: null, form: '' },
      { persist: persist({ key: 'workspace', storage }) },
    );

    workspace$.form.set('draft saving');
    workspace$.form.set(createExport(() => restorePods({ only: [workspace$.account] })));
    first.reject(new Error('Initial write aborted'));
    await settle();

    expect(JSON.parse(readDisk())).toEqual({ account: null, form: 'review export' });
  });

  it('stores a reset that a toJSON() makes in a write of a storage that answers at once', () => {
    let disk = '{"account":"Ada","form":"old draft"}';
    const storage: StorageAdapter = {
      getItem: () => disk,
      setItem(_key, value) {
        disk = value;
      },
    };
    const workspace$ = pod<{ account: string | null; form: unknown }>(
      { account: null, form: '' },
      { persist: persist({ key: 'workspace', storage }) },
    );

    workspace$.form.set(createExport(() => restorePods({ only: [workspace$.account] })));

    expect(JSON.parse(disk)).toEqual({ account: null, form: 'review export' });
  });

  it('reports a listener that a change made by a waiting write wakes, and throws', async () => {
    const reported: unknown[] = [];
    const reportErrorBefore = globalThis.reportError;
    globalThis.reportError = (error: unknown) => reported.push(error);
    const { storage, endings } = createSlowWrites();
    const count$ = pod(0, { persist: persist({ key: 'count', storage }) });
    const alarm$ = pod(false);
    alarm$.onChange((isRinging) => {
      if (isRinging) {
        throw new Error('the alarm listener failed');
      }
    });

    try {
      count$.set(1);
      count$.set(createExport(() => alarm$.set(true)) as never);
      endings[0](true);
      await settle();
    } finally {
      globalThis.reportError = reportErrorBefore;
    }

    expect(reported).toEqual([new Error('the alarm listener failed')]);
  });

  it('is stopped by the loop guard when every toJSON() changes the pod, with a storage that answers at once', () => {
    let saves = 0;
    const storage: StorageAdapter = { getItem: () => null, setItem() {} };
    const workspace$ = pod<{ count: number; form: unknown }>(
      { count: 0, form: '' },
      { persist: persist({ key: 'workspace', storage }) },
    );

    expect(() =>
      workspace$.form.set({
        toJSON() {
          saves += 1;
          workspace$.count.set(saves);
          return 'export';
        },
      }),
    ).toThrow('a satellite keeps updating a pod it reads');
    expect(saves).toBeLessThan(200);
  });
});

describe('persist: a storage operation that may be watched once', () => {
  afterEach(() => {
    restorePods();
  });

  /** `pending` as an operation whose `then` may be read once only, as `await` reads it. */
  function watchedOnce<T>(pending: Promise<T>): Promise<T> {
    const operation = new (class StorageOperation<U> extends Promise<U> {})<T>(
      (resolve, reject) => {
        pending.then(resolve, reject);
      },
    );
    const then = operation.then.bind(operation);
    let isWatched = false;
    return Object.defineProperty(operation, 'then', {
      get() {
        if (isWatched) {
          throw new Error('This storage operation is already being observed');
        }
        isWatched = true;
        return then;
      },
    });
  }

  it('loads what a read that may be watched once gives', async () => {
    const storage: StorageAdapter = {
      getItem: () => watchedOnce(Promise.resolve('"dark"')),
      setItem() {},
    };

    const theme$ = pod('light', { persist: persist({ key: 'theme', storage }) });
    await liftoff(theme$.isHydrated);

    expect(theme$.get()).toBe('dark');
  });

  it('waits for a write that may be watched once before it makes the next', async () => {
    const first = deferred<void>();
    const started: string[] = [];
    let disk = '"light"';
    const storage: StorageAdapter = {
      getItem: () => disk,
      setItem(_key, value) {
        started.push(value);
        if (started.length === 1) {
          return watchedOnce(first.promise.then(() => void (disk = value)));
        }
        disk = value;
      },
    };
    const theme$ = pod('light', { persist: persist({ key: 'theme', storage }) });

    theme$.set('dark');
    theme$.set('contrast');
    await settle();
    expect(started).toEqual(['"dark"']);
    first.resolve();
    await settle();

    expect(started).toEqual(['"dark"', '"contrast"']);
    expect(disk).toBe('"contrast"');
  });

  it('makes the write that waited when a then() answers twice', async () => {
    const started: string[] = [];
    const storage: StorageAdapter = {
      getItem: () => null,
      setItem(_key, value) {
        started.push(value);
        return {
          then(onWritten: () => void, onFailed: () => void) {
            setTimeout(() => {
              onWritten();
              onFailed();
              onWritten();
            }, 0);
          },
        };
      },
    };
    const count$ = pod(0, { persist: persist({ key: 'count', storage }) });

    count$.set(1);
    count$.set(2);
    await settle();
    await settle();

    expect(started).toEqual(['1', '2']);
  });

  it('ends a write as failed when its then() throws', async () => {
    const started: string[] = [];
    const storage: StorageAdapter = {
      getItem: () => null,
      setItem(_key, value) {
        started.push(value);
        return {
          then() {
            throw new Error('The transaction is closed');
          },
        };
      },
    };
    const count$ = pod(0, { persist: persist({ key: 'count', storage }) });

    count$.set(1);
    count$.set(0);
    await settle();

    expect(started).toEqual(['1', '0']);
  });
});

describe('persist: a root that has no JSON text', () => {
  afterEach(() => {
    restorePods();
  });

  const rootsWithoutText: Array<[string, unknown]> = [
    ['undefined', undefined],
    ['a symbol', Symbol('draft')],
    ['a function', () => 'draft'],
  ];

  for (const [described, value] of rootsWithoutText) {
    it(`keeps what storage holds when the root is set to ${described}`, () => {
      const disk = new Map([['draft', '"last valid draft"']]);
      const storage: StorageAdapter = {
        getItem: (key) => disk.get(key) ?? null,
        setItem: (key, text) => void disk.set(key, text),
      };
      const draft$ = pod<unknown>('', { persist: persist({ key: 'draft', storage }) });

      // (In a function: a function given to .set() is an updater)
      draft$.set(() => value);

      expect(disk.get('draft')).toBe('"last valid draft"');
      expect(pod<unknown>('', { persist: persist({ key: 'draft', storage }) }).get()).toBe(
        'last valid draft',
      );
    });
  }

  it('writes the next value that has text', () => {
    const disk = new Map<string, string>();
    const storage: StorageAdapter = {
      getItem: (key) => disk.get(key) ?? null,
      setItem: (key, text) => void disk.set(key, text),
    };
    const draft$ = pod<unknown>('', { persist: persist({ key: 'draft', storage }) });

    draft$.set(undefined);
    draft$.set('new draft');

    expect(disk.get('draft')).toBe('"new draft"');
  });
});

describe('persist: a reset that reaches a pod as it starts to load', () => {
  afterEach(() => {
    restorePods();
  });

  it('holds a restorePods() that the read sets off before it returns its promise', async () => {
    const read = deferred<string>();
    let disk = '"Ada"';
    const storage: StorageAdapter = {
      getItem() {
        restorePods();
        return read.promise;
      },
      setItem: (_key, value) => void (disk = value),
    };
    const workspace$ = pod<string | null>(null, {
      persist: persist({ key: 'workspace', storage }),
    });

    read.resolve(disk);
    await liftoff(workspace$.isHydrated);

    expect(workspace$.get()).toBeNull();
    expect(disk).toBe('null');
  });

  it('holds a restorePods() that a read which answers at once sets off', () => {
    let disk = '"Ada"';
    const storage: StorageAdapter = {
      getItem() {
        restorePods();
        return disk;
      },
      setItem: (_key, value) => void (disk = value),
    };

    const workspace$ = pod<string | null>(null, {
      persist: persist({ key: 'workspace', storage }),
    });

    expect(workspace$.get()).toBeNull();
    expect(disk).toBe('null');
  });

  it('is not reached by restorePods() when it was created with restorable: false', async () => {
    const read = deferred<string>();
    const storage: StorageAdapter = {
      getItem() {
        restorePods();
        return read.promise;
      },
      setItem() {},
    };
    const workspace$ = pod<string | null>(null, {
      persist: persist({ key: 'workspace', storage }),
      restorable: false,
    });

    read.resolve('"Ada"');
    await liftoff(workspace$.isHydrated);

    expect(workspace$.get()).toBe('Ada');
  });
});

describe('persist: a read that failed', () => {
  afterEach(() => {
    restorePods();
  });

  type Workspace = { account: string | null; draft: string };
  const initial: Workspace = { account: null, draft: '' };
  const stored = '{"account":"Ada","draft":"reference document"}';

  it('stores a sign-out of the account made while the read was pending', async () => {
    const { storage, readDisk, fail } = createSlowRead(stored);
    const workspace$ = pod<Workspace>(initial, { persist: persist({ key: 'workspace', storage }) });

    restorePods({ only: [workspace$.account] });
    fail();
    await liftoff(workspace$.isHydrated);

    expect(workspace$.get()).toEqual(initial);
    expect(JSON.parse(readDisk())).toEqual(initial);
  });

  it('stores a reset of a child pod made while the read was pending', async () => {
    const { storage, readDisk, fail } = createSlowRead(stored);
    const workspace$ = pod<Workspace>(initial, { persist: persist({ key: 'workspace', storage }) });

    workspace$.account.reset();
    fail();
    await liftoff(workspace$.isHydrated);

    expect(JSON.parse(readDisk())).toEqual(initial);
  });

  it('writes nothing after a read that failed while nothing was reset, so the next open can read again', async () => {
    const { storage, written, fail } = createSlowRead(stored);
    const workspace$ = pod<Workspace>(initial, { persist: persist({ key: 'workspace', storage }) });

    fail();
    await liftoff(workspace$.isHydrated);

    expect(workspace$.get()).toEqual(initial);
    expect(written).toEqual([]);
  });

  it('stores a sign-out made while a read that threw at once was under way', () => {
    const written: string[] = [];
    const storage: StorageAdapter = {
      getItem() {
        restorePods();
        throw new Error('The read was aborted');
      },
      setItem: (_key, value) => void written.push(value),
    };

    pod<Workspace>(initial, { persist: persist({ key: 'workspace', storage }) });

    expect(written).toEqual([JSON.stringify(initial)]);
  });

  it('writes nothing when nothing was stored', () => {
    const written: string[] = [];
    const storage: StorageAdapter = {
      getItem: () => null,
      setItem: (_key, value) => void written.push(value),
    };

    pod<Workspace>(initial, { persist: persist({ key: 'workspace', storage }) });

    expect(written).toEqual([]);
  });

  it('keeps a sign-out made while a read that then succeeded was pending, and the draft', async () => {
    const { storage, readDisk, answer } = createSlowRead(stored);
    const workspace$ = pod<Workspace>(initial, { persist: persist({ key: 'workspace', storage }) });

    restorePods({ only: [workspace$.account] });
    answer();
    await liftoff(workspace$.isHydrated);

    const expected = { account: null, draft: 'reference document' };
    expect(workspace$.get()).toEqual(expected);
    expect(JSON.parse(readDisk())).toEqual(expected);
  });
});

describe('persist: a reset that leaves the value as it was', () => {
  afterEach(() => {
    restorePods();
  });

  type Workspace = { account: string | null; draft: string };
  const initial: Workspace = { account: null, draft: '' };
  const stored = '{"account":"Ada","draft":"reference document"}';

  /** A workspace whose read failed: it shows the defaults, and storage still holds Ada. */
  async function openAfterFailedRead() {
    const read = createSlowRead(stored);
    const workspace$ = pod<Workspace>(initial, {
      persist: persist({ key: 'workspace', storage: read.storage }),
    });
    read.fail();
    await liftoff(workspace$.isHydrated);
    return { ...read, workspace$ };
  }

  it('stores a bare restorePods() made after a read that failed', async () => {
    const { readDisk, written } = await openAfterFailedRead();

    restorePods();

    expect(JSON.parse(readDisk())).toEqual(initial);
    expect(written).toHaveLength(1);
  });

  it('stores a restorePods({ except }) that leaves another pod out, after a read that failed', async () => {
    const { readDisk } = await openAfterFailedRead();
    const preferences$ = pod({ theme: 'dark' });
    preferences$.theme.set('light');

    restorePods({ except: [preferences$] });

    expect(JSON.parse(readDisk())).toEqual(initial);
  });

  it('stores a restorePods({ except }) that keeps one of its own fields, after a read that failed', async () => {
    const { workspace$, readDisk } = await openAfterFailedRead();

    restorePods({ except: [workspace$.draft] });

    expect(JSON.parse(readDisk())).toEqual(initial);
  });

  it('stores a reset of a child pod made after a read that failed', async () => {
    const { workspace$, readDisk } = await openAfterFailedRead();

    restorePods({ only: [workspace$.account] });

    expect(JSON.parse(readDisk())).toEqual(initial);
  });

  it('stores a .reset() of a child pod whose parent holds nothing, after a read that failed', async () => {
    const read = createSlowRead('{"session":{"account":"Ada"}}');
    const workspace$ = pod<{ session: { account: string } | null }>(
      { session: null },
      { persist: persist({ key: 'workspace', storage: read.storage }) },
    );
    read.fail();
    await liftoff(workspace$.isHydrated);

    (workspace$.session as unknown as { account: { reset(): void } }).account.reset();

    expect(JSON.parse(read.readDisk())).toEqual({ session: null });
  });

  it('stores a reset after a write that failed, when the reset leaves the value as it was', async () => {
    const { storage, written, endings } = createSlowWrites();
    const account$ = pod<string | null>('guest', { persist: persist({ key: 'account', storage }) });

    account$.set('Ada');
    account$.set('guest');
    endings[0](false);
    await settle();
    endings[1](false);
    await settle();
    expect(written).toEqual(['"Ada"', '"guest"']);

    account$.reset();

    expect(written).toEqual(['"Ada"', '"guest"', '"guest"']);
  });

  it('writes nothing for a reset that leaves the value as it was after a read that worked', () => {
    const written: string[] = [];
    const storage: StorageAdapter = {
      getItem: () => '"guest"',
      setItem: (_key, value) => void written.push(value),
    };
    const account$ = pod<string | null>('guest', { persist: persist({ key: 'account', storage }) });

    account$.reset();
    restorePods();

    expect(written).toEqual([]);
  });

  it('writes nothing for a reset made while the pod still loads, until loading ends', async () => {
    const { storage, written, answer } = createSlowRead(stored);
    const workspace$ = pod<Workspace>(initial, { persist: persist({ key: 'workspace', storage }) });

    restorePods();
    expect(written).toEqual([]);
    answer();
    await liftoff(workspace$.isHydrated);

    expect(written).toEqual([JSON.stringify(initial)]);
  });

  it('writes nothing after a read that failed while nothing was reset', async () => {
    const { written } = await openAfterFailedRead();
    await settle();

    expect(written).toEqual([]);
  });

  it('writes the reset value once when a reset changes the value after a read that failed', async () => {
    const { workspace$, written } = await openAfterFailedRead();
    workspace$.account.set('Grace');

    restorePods();

    expect(written).toEqual([
      JSON.stringify({ account: 'Grace', draft: '' }),
      JSON.stringify(initial),
    ]);
  });

  it('stores a reset made by setItem itself once, after the write that made it', () => {
    const written: string[] = [];
    let account$: { reset(): void } | undefined;
    const storage: StorageAdapter = {
      getItem: () => {
        throw new Error('The read was aborted');
      },
      setItem(_key, value) {
        written.push(value);
        account$?.reset();
      },
    };
    const workspace$ = pod<Workspace>(initial, { persist: persist({ key: 'workspace', storage }) });
    account$ = workspace$.account;

    workspace$.account.set('Ada');

    expect(written).toEqual([
      JSON.stringify({ account: 'Ada', draft: '' }),
      JSON.stringify(initial),
    ]);
  });

  it('writes nothing for a computed pod over it that restorePods({ only }) lists', async () => {
    const { workspace$, written } = await openAfterFailedRead();
    const account$ = pod(() => workspace$.account.get());

    restorePods({ only: [account$] });

    expect(written).toEqual([]);
  });

  it('is not given to a pod created with restorable: false, which a bare restorePods() leaves alone', async () => {
    const read = createSlowRead(stored);
    pod<Workspace>(initial, {
      persist: persist({ key: 'workspace', storage: read.storage }),
      restorable: false,
    });
    read.fail();
    await settle();

    restorePods();

    expect(read.written).toEqual([]);
  });
});

describe('persist: what is a tag', () => {
  afterEach(() => {
    restorePods();
  });

  it('loads a Map that was stored as pairs', () => {
    expect(load(null, '{"__type":"Map","value":[["eu-west",4]]}')).toEqual(
      new Map([['eu-west', 4]]),
    );
  });

  it('keeps a record whose rows have three columns, with every column', () => {
    const record = { __type: 'Map', value: [['eu-west', 4, 'legacy band']] };

    expect(load(null, JSON.stringify(record))).toEqual(record);
  });

  it('keeps a record whose rows are not all lists', () => {
    const record = { __type: 'Map', value: [['eu-west', 4], 'other'] };

    expect(load(null, JSON.stringify(record))).toEqual(record);
  });

  const foreignRecords: Array<[string, unknown]> = [
    ['an object as its __type', { __type: { display: 'catalog response' }, value: 'sku' }],
    [
      'an object with a toString field as its __type',
      { __type: { toString: 'SKU label' }, value: 'sku' },
    ],
    ['a list that names a tag as its __type', { __type: ['Map'], value: [['sku', 7]] }],
    ['a number as its __type', { __type: 7, value: [] }],
    ['a name of Object.prototype as its __type', { __type: 'hasOwnProperty', value: [] }],
    ['a Set tag whose value is no list', { __type: 'Set', value: 'sku' }],
    ['a Map tag whose value is no list', { __type: 'Map', value: { sku: 7 } }],
    ['a Date tag whose value is null', { __type: 'Date', value: null }],
    ['a Date tag whose value is a number', { __type: 'Date', value: 0 }],
    ['a BigInt tag whose value is a number', { __type: 'BigInt', value: 12 }],
    ['a BigInt tag whose value is no number', { __type: 'BigInt', value: 'twelve' }],
    ['an Object tag whose value is no list', { __type: 'Object', value: 'sku' }],
    ['an Object tag whose fields are rows of three', { __type: 'Object', value: [['a', 1, 2]] }],
  ];

  for (const [described, record] of foreignRecords) {
    it(`keeps a record with ${described}, and loads the fields beside it`, () => {
      const stored = { theme: 'dark', layout: 'compact', catalog: record };
      const defaults = { theme: 'light', layout: 'comfortable', catalog: null };

      expect(load(defaults, JSON.stringify(stored))).toEqual(stored);
    });
  }

  it('still loads a Date, a BigInt, a Set and an object with a __type written by this build', () => {
    const value = {
      when: new Date(0),
      large: 12n,
      tags: new Set(['a']),
      profile: { __type: 'Map', columns: ['sku'] },
    };
    let disk: string | null = null;
    const storage: StorageAdapter = {
      getItem: () => disk,
      setItem: (_key, text) => void (disk = text),
    };
    const value$ = pod<typeof value | null>(null, { persist: persist({ key: 'value', storage }) });

    value$.set(value);

    expect(pod(null, { persist: persist({ key: 'value', storage }) }).get()).toEqual(value);
  });
});

describe('persist: a __type field that holds nothing', () => {
  afterEach(() => {
    restorePods();
  });

  const reopen = (value: unknown): unknown => {
    let disk: string | null = null;
    const storage: StorageAdapter = {
      getItem: () => disk,
      setItem: (_key, text) => void (disk = text),
    };
    const defaults = { __type: 'manual' as unknown, columns: ['sku'] };
    const profile$ = pod(defaults, { persist: persist({ key: 'import-profile', storage }) });
    profile$.__type.set(() => value);
    return pod(defaults, { persist: persist({ key: 'import-profile', storage }) }).get();
  };

  it('is back at its default after a reload when it was set to undefined', () => {
    expect(reopen(undefined)).toEqual({ __type: 'manual', columns: ['sku'] });
  });

  it('is loaded as it was when it spells a tag', () => {
    expect(reopen('Map')).toEqual({ __type: 'Map', columns: ['sku'] });
  });
});

describe('persist: a reset inside a launch', () => {
  afterEach(() => {
    restorePods();
  });

  type Editor = { draft: string; theme: string };
  const initial: Editor = { draft: '', theme: 'light' };
  const saved: Editor = { draft: 'Client proposal', theme: 'dark' };
  const replacement: Editor = { draft: 'Proposal from template', theme: 'dark' };

  /** Resets the editor and imports a replacement in one launch. */
  function resetAndImport(reset: (editor$: Pod<Editor>) => void, failsFinalWrite = false) {
    let disk = JSON.stringify(saved);
    const written: Editor[] = [];
    const storage: StorageAdapter = {
      getItem: () => disk,
      setItem(_key, text) {
        const value = JSON.parse(text) as Editor;
        written.push(value);
        if (failsFinalWrite && value.draft === replacement.draft) {
          throw new Error('Quota exceeded');
        }
        disk = text;
      },
    };
    const options = { persist: persist({ key: 'editor', storage }) };
    const editor$ = pod(initial, options);
    const heard: Editor[] = [];
    const [stopListening] = editor$.onChange((value) => void heard.push(value));
    launchPods(() => {
      reset(editor$);
      editor$.hydrate(replacement);
    });
    stopListening();
    return { written, heard, live: editor$.get(), reopened: pod(initial, options).get() };
  }

  const resets: Array<[string, (editor$: Pod<Editor>) => void]> = [
    ['a reset of the root', (editor$) => editor$.reset()],
    ['a reset of a child pod', (editor$) => editor$.draft.reset()],
    ['restorePods({ only })', (editor$) => restorePods({ only: [editor$] })],
    ['restorePods({ except }) of a field', (editor$) => restorePods({ except: [editor$.theme] })],
    ['a hydrate to the initial value', (editor$) => editor$.hydrate(initial)],
  ];

  for (const [described, reset] of resets) {
    it(`writes the final value once for ${described} and an import in one launch`, () => {
      const result = resetAndImport(reset);

      expect(result.heard).toEqual([replacement]);
      expect(result.written).toEqual([replacement]);
      expect(result.reopened).toEqual(replacement);
    });
  }

  for (const [described, reset] of [resets[0], resets[4]]) {
    it(`keeps the saved draft for ${described} when the final write fails`, () => {
      const result = resetAndImport(reset, true);

      expect(result.live).toEqual(replacement);
      expect(result.reopened).toEqual(saved);
    });
  }

  it('writes each of two persisted pods once, with its final value, for one restorePods()', () => {
    const written: string[] = [];
    const storage: StorageAdapter = {
      getItem: () => null,
      setItem: (key, text) => void written.push(`${key}=${text}`),
    };
    const first$ = pod(0, { persist: persist({ key: 'first', storage }) });
    const second$ = pod(0, { persist: persist({ key: 'second', storage }) });
    first$.set(1);
    second$.set(1);
    written.length = 0;

    launchPods(() => {
      restorePods();
      first$.set(2);
    });

    expect(written.sort()).toEqual(['first=2', 'second=0']);
  });

  it('writes a reset after a read that failed when the launch that made it closes', async () => {
    const read = createSlowRead('{"draft":"saved"}');
    const editor$ = pod(initial, { persist: persist({ key: 'editor', storage: read.storage }) });
    read.fail();
    await liftoff(editor$.isHydrated);

    launchPods(() => {
      restorePods();
      expect(read.written).toEqual([]);
    });

    expect(read.written).toEqual([JSON.stringify(initial)]);
  });

  type Status = { draft: string; status: string };
  const startingStatus: Status = { draft: '', status: 'idle' };
  const retryKinds = [
    'a storage that answers at once',
    'a storage that answers later',
    'a listener',
  ];

  for (const retriedBy of retryKinds) {
    it(`is reached by the next restorePods() after ${retriedBy} edits the pod as a reset is stored`, async () => {
      let disk: string | null = null;
      let editor$: Pod<Status> | undefined;
      let isResetting = false;
      const retry = (): void => {
        if (!isResetting || editor$?.draft.peek() !== '') {
          return;
        }
        isResetting = false;
        editor$.status.set('retry');
      };
      const storage: StorageAdapter = {
        getItem: () => disk,
        setItem(_key, text) {
          disk = text;
          if (retriedBy === retryKinds[0]) {
            retry();
          }
          if (retriedBy === retryKinds[1]) {
            queueMicrotask(retry);
          }
        },
      };
      const options = { persist: persist({ key: 'editor', storage }) };
      editor$ = pod(startingStatus, options);
      const [stopListening] = retriedBy === retryKinds[2] ? editor$.onChange(retry) : [() => {}];

      editor$.draft.set('invoice');
      await Promise.resolve();
      isResetting = true;
      restorePods();
      await Promise.resolve();
      expect(editor$.get()).toEqual({ draft: '', status: 'retry' });
      restorePods();
      await Promise.resolve();
      stopListening();

      expect(editor$.get()).toEqual(startingStatus);
      expect(pod(startingStatus, options).get()).toEqual(startingStatus);
    });
  }
});

describe('persist: a stored object that cannot be laid over the pod', () => {
  afterEach(() => {
    restorePods();
  });

  /** A default whose one field is a getter that throws: spreading it throws. */
  function createDefaultsThatThrow(): { theme: string } {
    return Object.defineProperty({} as { theme: string }, 'theme', {
      enumerable: true,
      get(): string {
        throw new Error('the defaults cannot be read');
      },
    });
  }

  it('loads the stored object as it was stored when the pod object cannot be spread', () => {
    const storage: StorageAdapter = { getItem: () => '{"theme":"dark"}', setItem() {} };
    const settings$ = pod(createDefaultsThatThrow(), {
      persist: persist({ key: 'settings', storage }),
    });

    expect(settings$.get()).toEqual({ theme: 'dark' });
    expect(settings$.isHydrated.get()).toBe(true);
  });

  it('loads the stored object as it was stored, from a storage that answers later', async () => {
    const storage: StorageAdapter = {
      getItem: () => Promise.resolve('{"theme":"dark"}'),
      setItem() {},
    };
    const settings$ = pod(createDefaultsThatThrow(), {
      persist: persist({ key: 'settings', storage }),
    });
    await settle();

    expect(settings$.get()).toEqual({ theme: 'dark' });
    expect(settings$.isHydrated.get()).toBe(true);
  });
});
