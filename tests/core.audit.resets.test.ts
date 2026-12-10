import { afterEach, describe, expect, it } from 'vitest';
import { pod, persist, restorePods } from '../src/index';

afterEach(() => {
  restorePods();
});

interface Upload {
  name: string;
}

type Uploads = Upload[] | null | undefined;

const LIST_SHAPES: Array<[label: string, value: Uploads]> = [
  ['null', null],
  ['nothing', undefined],
  ['an empty list', []],
  ['one row', [{ name: 'first.csv' }]],
  ['two rows', [{ name: 'first.csv' }, { name: 'second.csv' }]],
  // eslint-disable-next-line no-sparse-arrays
  ['a list with an empty slot', [, { name: 'second.csv' }] as Upload[]],
];

type Workspace$ = ReturnType<typeof createWorkspace>;

function createWorkspace(initialUploads: Uploads, currentUploads: Uploads) {
  const workspace$ = pod<{ uploads: Uploads; search: string }>({
    uploads: initialUploads,
    search: '',
  });
  workspace$.uploads.set(currentUploads);
  workspace$.search.set('invoices');
  return workspace$;
}

const SELECTIONS: Array<[label: string, reset: (workspace$: Workspace$) => void]> = [
  ['a whole reset', () => restorePods()],
  ['only the length', (workspace$) => restorePods({ only: [workspace$.uploads.length] })],
  ['all but the length', (workspace$) => restorePods({ except: [workspace$.uploads.length] })],
  ['only the first row', (workspace$) => restorePods({ only: [workspace$.uploads[0]!] })],
  ['all but the first row', (workspace$) => restorePods({ except: [workspace$.uploads[0]!] })],
  [
    'all but a field of the first row',
    (workspace$) => restorePods({ except: [workspace$.uploads[0]!.name] }),
  ],
];

describe('a reset where a list is not there, or was not there at the start', () => {
  // The tester's 216 combinations: every shape a nullable list can be created with,
  // every shape it can hold now, every way of choosing what to reset
  for (const [selectionLabel, reset] of SELECTIONS) {
    it(`${selectionLabel} leaves a list or nothing, never another kind of value, and throws nothing`, () => {
      const outcomes: string[] = [];
      for (const [initialLabel, initialUploads] of LIST_SHAPES) {
        for (const [currentLabel, currentUploads] of LIST_SHAPES) {
          const workspace$ = createWorkspace(initialUploads, currentUploads);
          try {
            reset(workspace$);
          } catch (error) {
            outcomes.push(`${initialLabel} / ${currentLabel}: threw ${String(error)}`);
            continue;
          }
          const uploads = workspace$.uploads.peek();
          if (uploads != null && !Array.isArray(uploads)) {
            outcomes.push(`${initialLabel} / ${currentLabel}: ${JSON.stringify(uploads)}`);
          }
          const expectedSearch = selectionLabel.startsWith('only') ? 'invoices' : '';
          if (workspace$.search.peek() !== expectedSearch) {
            outcomes.push(`${initialLabel} / ${currentLabel}: search ${workspace$.search.peek()}`);
          }
          restorePods();
        }
      }
      expect(outcomes).toEqual([]);
    });
  }

  it('keeps a list that holds nothing now as nothing when one of its rows is left out', () => {
    const workspace$ = createWorkspace([{ name: 'queued.csv' }], null);

    restorePods({ except: [workspace$.uploads[0]!] });

    expect(workspace$.get()).toEqual({ uploads: null, search: '' });
  });

  it('keeps a list that holds nothing now as nothing when its length is left out', () => {
    const workspace$ = createWorkspace([{ name: 'queued.csv' }], undefined);

    restorePods({ except: [workspace$.uploads.length] });

    expect(workspace$.get()).toEqual({ uploads: undefined, search: '' });
  });

  it('keeps a whole list that was not there at the start when one of its rows is left out', () => {
    const workspace$ = createWorkspace(null, [{ name: 'chosen.csv' }, { name: 'other.csv' }]);

    restorePods({ except: [workspace$.uploads[1]!.name] });

    expect(workspace$.get()).toEqual({
      uploads: [{ name: 'chosen.csv' }, { name: 'other.csv' }],
      search: '',
    });
  });

  it('writes nothing for the length of a list that holds nothing now', () => {
    const files$ = pod<Upload[] | null>([{ name: 'ready.csv' }]);
    files$.set(null);

    restorePods({ only: [files$.length] });

    expect(files$.get()).toBeNull();
  });

  it('writes nothing for the length of a list that was null at the start', () => {
    const files$ = pod<Upload[] | null>(null);
    files$.set([{ name: 'export.csv' }]);

    restorePods({ only: [files$.length] });

    expect(files$.get()).toEqual([{ name: 'export.csv' }]);
  });

  it('resets everything else it was given after the length of a list that was null at the start', () => {
    const files$ = pod<Upload[] | null | undefined>(undefined);
    const session$ = pod('signed out');
    files$.set([{ name: 'customer-export.csv' }]);
    session$.set('signed in');

    restorePods({ only: [files$.length, session$] });

    expect(session$.get()).toBe('signed out');
  });

  it('still cuts a list back to its first length when there is a list now and was one then', () => {
    const files$ = pod<Upload[] | null>([{ name: 'ready.csv' }]);
    files$.push({ name: 'late.csv' });

    restorePods({ only: [files$.length] });

    expect(files$.get()).toEqual([{ name: 'ready.csv' }]);
  });

  it('writes nothing for a row of a list that holds nothing now', () => {
    const files$ = pod<Upload[] | null>([{ name: 'ready.csv' }]);
    files$.set(null);

    restorePods({ only: [files$[0]!] });

    expect(files$.get()).toBeNull();
  });

  it('writes nothing for a field below a list that holds nothing now', () => {
    const files$ = pod<Upload[] | null>([{ name: 'ready.csv' }]);
    files$.set(null);

    restorePods({ only: [files$[0]!.name] });

    expect(files$.get()).toBeNull();
  });
});

describe('a reset where an object is not there, or was not there at the start', () => {
  interface Profile {
    name: string;
    age: number;
  }

  it('writes nothing for a field of an object that is null now', () => {
    const account$ = pod<{ profile: Profile | null }>({ profile: { name: 'Ada', age: 36 } });
    account$.profile.set(null);

    restorePods({ only: [account$.profile.name] });

    expect(account$.profile.get()).toBeNull();
  });

  it('throws nothing for a field of what holds a Date now, and resets what follows it', () => {
    const plan$ = pod<{ due: { day: number } | Date }>({ due: { day: 1 } });
    const note$ = pod('draft');
    plan$.due.set(new Date(0));
    note$.set('sent');

    restorePods({ only: [(plan$.due as unknown as { day: typeof note$ }).day, note$] });

    expect(note$.get()).toBe('draft');
    expect(plan$.due.get()).toEqual(new Date(0));
  });

  it('keeps an object that is null now as null when one of its fields is left out', () => {
    const account$ = pod<{ profile: Profile | null; search: string }>({
      profile: { name: 'Ada', age: 36 },
      search: '',
    });
    account$.profile.set(null);
    account$.search.set('grace');

    restorePods({ except: [account$.profile.name] });

    expect(account$.get()).toEqual({ profile: null, search: '' });
  });

  it('keeps a whole object that was null at the start when one of its fields is left out', () => {
    const account$ = pod<{ profile: Profile | null; search: string }>({
      profile: null,
      search: '',
    });
    account$.profile.set({ name: 'Grace', age: 45 });
    account$.search.set('ada');

    restorePods({ except: [account$.profile.name] });

    expect(account$.get()).toEqual({ profile: { name: 'Grace', age: 45 }, search: '' });
  });

  it('leaves a whole root out that was null at the start when one of its fields is left out', () => {
    const profile$ = pod<Profile | null>(null);
    profile$.set({ name: 'Grace', age: 45 });

    restorePods({ except: [profile$.name] });

    expect(profile$.get()).toEqual({ name: 'Grace', age: 45 });
  });
});

describe('a reset that leaves a pod inside a list out, where lists hold lists', () => {
  it('keeps the outer list whole for a cell of an inner list', () => {
    const sheet$ = pod({ cells: [['a1', 'a2']], title: 'Draft' });
    sheet$.cells.set([['b1', 'b2'], ['c1']]);
    sheet$.title.set('Final');

    restorePods({ except: [sheet$.cells[0]![1]!] });

    expect(sheet$.get()).toEqual({ cells: [['b1', 'b2'], ['c1']], title: 'Draft' });
  });
});

describe('a reset that leaves a row of a stored list out while the list is null', () => {
  function createStorage() {
    const saved = new Map<string, string>();
    return {
      saved,
      storage: {
        getItem: (key: string) => saved.get(key),
        setItem: (key: string, contents: string) => {
          saved.set(key, contents);
        },
      },
    };
  }

  for (const absent of [null, undefined]) {
    it(`stores a list or nothing, and loads it again as one, when the list is ${String(absent)}`, () => {
      const { saved, storage } = createStorage();
      const initial = {
        uploads: [{ name: 'queued.csv' }, { name: 'summary.csv' }] as Uploads,
        search: '',
      };
      const workspace$ = pod(initial, { persist: persist({ key: 'workspace', storage }) });
      workspace$.uploads.set(absent);
      workspace$.search.set('invoice');

      restorePods({ except: [workspace$.uploads[0]!] });
      const reopened = pod(initial, {
        persist: persist({ key: 'workspace', storage }),
        restorable: false,
      });

      expect(workspace$.get()).toEqual({ uploads: absent, search: '' });
      // (JSON has no `undefined`: the field is left out, and loads as its first list)
      expect(JSON.parse(saved.get('workspace') as string)).toEqual(
        JSON.parse(JSON.stringify({ uploads: absent, search: '' })),
      );
      const reopenedUploads = reopened.get().uploads;
      expect(reopenedUploads === null || Array.isArray(reopenedUploads)).toBe(true);
    });
  }
});
