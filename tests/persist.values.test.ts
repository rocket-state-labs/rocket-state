import { describe, it, expect, vi, afterEach } from 'vitest';
import { pod, persist, restorePods } from '../src';
import { deserializeValue, serializeValue } from '../src/persist';

/** In-memory synchronous storage (behaves like `localStorage`). */
function createSyncStorage(initialEntries: Record<string, string> = {}) {
  const entries = new Map(Object.entries(initialEntries));
  const storage = {
    getItem: vi.fn((key: string): string | null => entries.get(key) ?? null),
    setItem: vi.fn((key: string, value: string): void => {
      entries.set(key, value);
    }),
  };
  return { storage, entries };
}

/** What a reload gives: the value written to storage, read back. */
function throughStorage<Value>(value: Value): Value {
  return deserializeValue(serializeValue(value)) as Value;
}

describe('what a persisted pod can hold', () => {
  afterEach(() => {
    restorePods();
  });

  describe('a Date that is not a date', () => {
    it('comes back as an invalid Date, not as 1970', () => {
      const loaded = throughStorage({ sentAt: new Date(Number.NaN) });

      expect(loaded.sentAt).toBeInstanceOf(Date);
      expect(Number.isNaN(loaded.sentAt.getTime())).toBe(true);
    });

    it('still comes back as itself when it is a real date', () => {
      const sentAt = new Date('2026-11-26T10:00:00.000Z');

      expect(throughStorage({ sentAt }).sentAt).toEqual(sentAt);
    });
  });

  describe('a BigInt', () => {
    it('comes back as the same BigInt', () => {
      const loaded = throughStorage({ id: 9007199254740993n, nested: [1n] });

      expect(loaded).toEqual({ id: 9007199254740993n, nested: [1n] });
    });

    it('does not stop the pod from being saved', () => {
      const { storage, entries } = createSyncStorage();
      const ledger$ = pod(
        { balance: 0n, owner: 'Ada' },
        { persist: persist({ key: 'ledger', storage }) },
      );

      ledger$.balance.set(12n);
      ledger$.owner.set('Grace');

      expect(deserializeValue(entries.get('ledger') as string)).toEqual({
        balance: 12n,
        owner: 'Grace',
      });
    });
  });

  describe("the app's own data with a __type field", () => {
    it.each([
      [{ __type: 'Set', value: [1, 2] }],
      [{ __type: 'Map', value: [['a', 1]] }],
      [{ __type: 'Date', value: '2026-11-26T10:00:00.000Z' }],
      [{ __type: 'BigInt', value: '12' }],
      [{ __type: 'Object', value: [['a', 1]] }],
      [{ __type: 'Invoice', value: 12, lines: [{ __type: 'Line', total: 3 }] }],
    ])('comes back as the plain object it was: %j', (record) => {
      const loaded = throughStorage({ record });

      expect(loaded.record).toEqual(record);
      expect(Object.getPrototypeOf(loaded.record)).toBe(Object.prototype);
    });

    it('keeps a real Map inside such an object', () => {
      const record = { __type: 'Set', members: new Map([['ada', new Set([1])]]) };

      expect(throughStorage(record)).toEqual(record);
    });

    it('is loaded into a pod as it was saved', () => {
      const { storage } = createSyncStorage();
      const saved$ = pod<{ shape: unknown }>(
        { shape: null },
        { persist: persist({ key: 'doc', storage }) },
      );
      saved$.shape.set({ __type: 'Set', value: ['a'] });

      const loaded$ = pod<{ shape: unknown }>(
        { shape: null },
        { persist: persist({ key: 'doc', storage }) },
      );

      expect(loaded$.shape.get()).toEqual({ __type: 'Set', value: ['a'] });
    });
  });

  describe('what an earlier version stored', () => {
    it('still loads a tagged Map, Set and Date', () => {
      const stored =
        '{"tags":{"__type":"Set","value":["a"]},"byId":{"__type":"Map","value":[["x",1]]},"at":{"__type":"Date","value":"2026-11-26T10:00:00.000Z"}}';

      expect(deserializeValue(stored)).toEqual({
        tags: new Set(['a']),
        byId: new Map([['x', 1]]),
        at: new Date('2026-11-26T10:00:00.000Z'),
      });
    });
  });
});
