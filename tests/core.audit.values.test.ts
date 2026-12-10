import { afterEach, describe, expect, it } from 'vitest';
import { launchPods, pod, restorePods, satellite } from '../src/index';

afterEach(() => {
  restorePods();
});

type Writable = Record<string, unknown>;

function hasOwnField(value: object, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(value, key);
}

describe('the length of a list', () => {
  const WRITE_METHODS = ['set', 'restore', 'reset', 'hydrate', 'readonly'];

  it('has no write method at the root', () => {
    const files$ = pod(['draft.txt', 'receipt.txt']);
    const length$ = files$.length as unknown as Writable;

    expect(WRITE_METHODS.filter((name) => length$[name] !== undefined)).toEqual([]);
  });

  it('has no write method below the root', () => {
    const files$ = pod({ files: ['draft.txt', 'receipt.txt'] }).files;
    const length$ = files$.length as unknown as Writable;

    expect(WRITE_METHODS.filter((name) => length$[name] !== undefined)).toEqual([]);
  });

  it('reads the length of the list', () => {
    const files$ = pod(['draft.txt', 'receipt.txt']);

    files$.push('notes.txt');

    expect(files$.length.get()).toBe(3);
  });

  it('throws the read-only error for an assignment to it', () => {
    const files$ = pod(['draft.txt']);
    const length$ = files$.length as unknown as Writable;

    expect(() => {
      length$.value = 0;
    }).toThrow('Rocket State: this pod is read-only');
  });

  it('is still put back by a reset that is given it', () => {
    const files$ = pod([{ path: 'draft.txt' }]);
    files$.push({ path: 'receipt.txt' });

    restorePods({ only: [files$.length] });

    expect(files$.get()).toEqual([{ path: 'draft.txt' }]);
  });

  it('wakes a reader of a position when the list resizes', () => {
    const files$ = pod(['draft.txt', 'receipt.txt']);
    const seen: unknown[] = [];
    const [stop] = satellite(() => {
      seen.push(files$[1]!.get());
    });

    files$.set(['receipt.txt']);
    stop();

    expect(seen).toEqual(['receipt.txt', undefined]);
  });

  it('leaves a field called length of an object writable', () => {
    const metadata$ = pod({ length: 100, unit: 'bytes' });

    metadata$.length.set(200);

    expect(metadata$.length.get()).toBe(200);
  });
});

describe('a field called __proto__, as JSON.parse makes it', () => {
  function importRecord(): Writable {
    return JSON.parse('{"__proto__":{"label":"SKU","width":18},"warehouse":"north"}') as Writable;
  }

  it('is a field of the snapshot', () => {
    const editor$ = pod(importRecord());

    const saved = editor$.snapshot();

    expect(hasOwnField(saved, '__proto__')).toBe(true);
    expect(Object.getPrototypeOf(saved)).toBe(Object.prototype);
  });

  it('is a field again after a snapshot is restored', () => {
    const editor$ = pod(importRecord());
    const saved = editor$.snapshot();
    editor$.warehouse.set('south');

    editor$.restore(saved);

    expect(editor$.get()).toEqual(importRecord());
    expect(hasOwnField(editor$.get(), '__proto__')).toBe(true);
  });

  it('keeps a field that holds a string in the snapshot', () => {
    const imported = JSON.parse('{"__proto__":"custom column","warehouse":"north"}') as Writable;
    const editor$ = pod(imported);

    expect(editor$.snapshot()).toEqual(imported);
  });

  it('stays a field when another field is written', () => {
    const editor$ = pod(importRecord());

    editor$.warehouse.set('south');

    expect(hasOwnField(editor$.get(), '__proto__')).toBe(true);
    expect(Object.getPrototypeOf(editor$.get())).toBe(Object.prototype);
  });

  it('is written as a field, and sets no prototype', () => {
    const editor$ = pod<Writable>({ warehouse: 'north' });
    const field$ = (editor$ as unknown as Record<string, { set(value: unknown): void }>).__proto__!;

    field$.set({ label: 'Bin' });

    expect(Object.getPrototypeOf(editor$.get())).toBe(Object.prototype);
    expect(hasOwnField(editor$.get(), '__proto__')).toBe(true);
    expect(editor$.get()).toEqual(
      JSON.parse('{"warehouse":"north","__proto__":{"label":"Bin"}}') as Writable,
    );
  });

  it('is written as a field by a second write in the same launch', () => {
    const editor$ = pod<Writable>({ warehouse: 'north' });
    const fields$ = editor$ as unknown as Record<string, { set(value: unknown): void }>;

    launchPods(() => {
      fields$.warehouse!.set('south');
      fields$.__proto__!.set(null);
    });

    expect(Object.getPrototypeOf(editor$.get())).toBe(Object.prototype);
    expect(editor$.get()).toEqual(JSON.parse('{"warehouse":"south","__proto__":null}') as Writable);
  });

  it('is put back as a field by a reset that leaves another field out', () => {
    const editor$ = pod(importRecord());
    editor$.warehouse.set('south');
    (editor$ as unknown as Record<string, { set(value: unknown): void }>).__proto__!.set('x');

    restorePods({ except: [editor$.warehouse] });

    expect(Object.getPrototypeOf(editor$.get())).toBe(Object.prototype);
    expect(editor$.get()).toEqual({ ...importRecord(), warehouse: 'south' });
  });
});

describe('a list with empty slots', () => {
  type Row = { sku: string };

  function createPage(): Row[] {
    const page = new Array<Row>(4);
    page[1] = { sku: 'bolt-17' };
    return page;
  }

  it('keeps its empty slots empty when an item is pushed', () => {
    const search$ = pod(createPage());

    search$.push({ sku: 'nut-29' });

    expect(Object.keys(search$.get())).toEqual(['1', '4']);
    expect(search$.get()).toHaveLength(5);
  });

  it('keeps the pod of an item when an item is pushed', () => {
    const search$ = pod(createPage());
    const bolt$ = search$[1];

    search$.push({ sku: 'nut-29' });

    expect(search$[1]).toBe(bolt$);
    expect(bolt$!.get()).toEqual({ sku: 'bolt-17' });
  });

  it('keeps its empty slots empty when an item is removed', () => {
    const page = createPage();
    page[3] = { sku: 'nut-29' };
    const search$ = pod(page);

    search$.remove((row) => row.sku === 'bolt-17');

    expect(Object.keys(search$.get())).toEqual(['2']);
    expect(search$.get()).toHaveLength(3);
    expect(search$[2]!.get()).toEqual({ sku: 'nut-29' });
  });

  it('asks about items only, never about an empty slot', () => {
    const search$ = pod(createPage());
    const asked: number[] = [];

    search$.remove((_row, index) => {
      asked.push(index);
      return false;
    });

    expect(asked).toEqual([1]);
  });

  it('keeps its empty slots empty when an item is written', () => {
    const search$ = pod(createPage());

    search$[1]!.sku.set('bolt-18');

    expect(Object.keys(search$.get())).toEqual(['1']);
    expect(search$.get()).toHaveLength(4);
  });

  it('keeps its empty slots empty in a snapshot', () => {
    const search$ = pod(createPage());

    expect(Object.keys(search$.snapshot())).toEqual(['1']);
    expect(search$.snapshot()).toHaveLength(4);
  });

  it('keeps its empty slots empty when a reset cuts it back', () => {
    const search$ = pod(createPage());
    search$.push({ sku: 'nut-29' });

    restorePods({ only: [search$.length] });

    expect(Object.keys(search$.get())).toEqual(['1']);
    expect(search$.get()).toHaveLength(4);
  });
});
