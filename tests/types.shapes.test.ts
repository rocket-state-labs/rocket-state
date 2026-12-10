import { describe, it, expect, expectTypeOf, afterEach } from 'vitest';
import {
  liftoff,
  origin,
  pod,
  persist,
  restorePods,
  type ExactAction,
  type Pod,
  type ReadonlyPod,
  type Reducer,
  type RestorablePod,
  type RestorePodsOptions,
  type StorageAdapter,
} from '../src';
import { asyncPod } from '../src/async';
import { reducerPod } from '../src/reducer';

describe('the types of pods', () => {
  afterEach(() => {
    restorePods();
  });

  describe('a pod of a tuple', () => {
    it('gives each position the type it has there', () => {
      const pair$ = pod<[number, string]>([1, 'one']);

      expectTypeOf(pair$[0]).toEqualTypeOf<Pod<number>>();
      expectTypeOf(pair$[1]).toEqualTypeOf<Pod<string>>();
      expectTypeOf(pair$[0].get()).toEqualTypeOf<number>();
      pair$[1].set('uno');

      expect(pair$.get()).toEqual([1, 'uno']);
    });

    it('does the same on a read-only view and in a computed pod', () => {
      const pair$ = pod<[number, { label: string }]>([1, { label: 'one' }]);
      const swapped$ = pod((): [{ label: string }, number] => [pair$[1].get(), pair$[0].get()]);

      expectTypeOf(pair$.readonly()[0]).toEqualTypeOf<ReadonlyPod<number>>();
      expectTypeOf(pair$.readonly()[1].label).toEqualTypeOf<ReadonlyPod<string>>();
      expectTypeOf(swapped$[0].label.get()).toEqualTypeOf<string>();
      expectTypeOf(swapped$[1].get()).toEqualTypeOf<number>();

      expect(swapped$[0].label.get()).toBe('one');
    });

    it('leaves a list as it was: every position has the item type', () => {
      const names$ = pod(['Ada', 'Grace']);

      expectTypeOf(names$[0]).toEqualTypeOf<Pod<string>>();
      expectTypeOf(names$[7]).toEqualTypeOf<Pod<string>>();
      expectTypeOf(names$.length).toEqualTypeOf<ReadonlyPod<number>>();
      expectTypeOf(names$.push).toBeCallableWith('Linus');
    });
  });

  describe('a pod whose list may be null', () => {
    it('says that an item and the length may read undefined', () => {
      const rows$ = pod<Array<{ name: string }> | null>(null);

      expectTypeOf(rows$.length.get()).toEqualTypeOf<number | undefined>();
      expectTypeOf(rows$[0].get()).toEqualTypeOf<{ name: string } | undefined>();
      expectTypeOf(rows$[0].name.get()).toEqualTypeOf<string | undefined>();
      expectTypeOf(rows$.readonly().length.get()).toEqualTypeOf<number | undefined>();
      expectTypeOf(rows$.push).toBeCallableWith({ name: 'Ada' });

      expect(rows$.length.get()).toBeUndefined();
      expect(rows$[0].name.get()).toBeUndefined();
    });
  });

  describe('a field named like a method of every pod, or by a symbol', () => {
    it('has no child pod in the types, as it has none when the code runs', () => {
      const metadata = Symbol('metadata');
      const record$ = pod({ reset: false, label: 'a', [metadata]: 1 });
      type Children = keyof typeof record$;

      expectTypeOf<'label'>().toMatchTypeOf<Children>();
      expectTypeOf<typeof metadata>().not.toMatchTypeOf<Children>();
      // `reset` is the method, and only that
      expectTypeOf(record$.reset).toBeFunction();
      expectTypeOf(record$.reset).not.toHaveProperty('get');
      expectTypeOf(record$.readonly()).not.toHaveProperty('reset');

      expect(record$.get().reset).toBe(false);
    });

    it("keeps isHydrated the pod's own on a persisted pod whose value has a field of that name", () => {
      const storage = { getItem: () => null, setItem() {} };
      const status$ = pod(
        { isHydrated: 'server status' },
        { persist: persist({ key: 'k', storage }) },
      );

      expectTypeOf(status$.isHydrated.get()).toEqualTypeOf<boolean>();

      expect(status$.isHydrated.get()).toBe(true);
      expect(status$.get().isHydrated).toBe('server status');
    });
  });

  describe('what a typed call may be given', () => {
    it('lets a storage that may be undefined be handed to persist', () => {
      const openSettings = (storage: StorageAdapter | undefined) =>
        pod({ theme: 'light' }, { persist: persist({ key: 'settings', storage }) });

      expectTypeOf(openSettings).returns.toMatchTypeOf<{ isHydrated: ReadonlyPod<boolean> }>();
    });

    it('reads an inline first state as the state of a reducer that has a type', () => {
      interface Settings {
        theme: 'light' | 'dark';
      }
      interface SetTheme {
        type: 'setTheme';
        theme: Settings['theme'];
      }
      const reducer: Reducer<Settings, SetTheme> = (_state, action) => ({ theme: action.theme });

      const settings$ = reducerPod(reducer, { theme: 'light' });
      settings$.dispatch((type) => ({ type: type.setTheme, theme: 'dark' }));

      expectTypeOf(settings$.get()).toEqualTypeOf<Settings>();
      expect(settings$.theme.get()).toBe('dark');
    });

    it('still takes the state of a reducer without types from its first state', () => {
      const counter$ = reducerPod((count) => count + 1, 0);

      expectTypeOf(counter$.get()).toEqualTypeOf<number>();
    });

    it('takes an origin after any number of arguments of a fetcher that takes any number', () => {
      const search$ = asyncPod(async (term: string, ...tags: string[]) => [term, ...tags]);

      expectTypeOf(search$.fetch).toBeCallableWith('boots', 'waterproof', 'sale');
      expectTypeOf(search$.fetch).toBeCallableWith('boots', 'waterproof', origin('Search'));
      expectTypeOf(search$.fetch).toBeCallableWith('boots', origin('Search'));
      search$.cancel();
    });

    it('refuses a field an action does not declare, also in one member of a union', () => {
      type Action = { type: 'added'; sku: string } | { type: 'cleared' };
      type ApiAction = { type: 'added'; sku: string; requestId: string } | { type: 'cleared' };
      type Refusal = ExactAction<Action, ApiAction>;

      expectTypeOf<Refusal>().toEqualTypeOf<{ 'a field this action does not have': 'requestId' }>();
      expectTypeOf<ExactAction<Action, Action>>().toEqualTypeOf<unknown>();
    });

    it('says that liftoff() resolves with what a promise in the pod resolves with', () => {
      const job$ = pod<Promise<{ jobId: number }> | null>(null);

      expectTypeOf(liftoff(job$)).toEqualTypeOf<Promise<{ jobId: number }>>();
    });
  });

  describe('what restorePods() accepts', () => {
    it('is every kind of pod', () => {
      const cart$ = pod({ items: [1] });
      const total$ = pod(() => cart$.items.get().length);
      const counter$ = reducerPod((count: number, _action: { type: 'add' }) => count + 1, 0);
      const user$ = asyncPod(() => Promise.resolve('Ada'));

      expectTypeOf(cart$).toMatchTypeOf<RestorablePod>();
      expectTypeOf(cart$.items).toMatchTypeOf<RestorablePod>();
      expectTypeOf(cart$.items[0]).toMatchTypeOf<RestorablePod>();
      expectTypeOf(cart$.readonly()).toMatchTypeOf<RestorablePod>();
      expectTypeOf(total$).toMatchTypeOf<RestorablePod>();
      expectTypeOf(counter$).toMatchTypeOf<RestorablePod>();
      expectTypeOf(user$.state).toMatchTypeOf<RestorablePod>();
      expectTypeOf(user$.data).toMatchTypeOf<RestorablePod>();
    });

    it('is not an object that merely has a peek()', () => {
      expectTypeOf<{ peek(): number }>().not.toMatchTypeOf<RestorablePod>();
      expectTypeOf<{ only: [undefined] }>().not.toMatchTypeOf<RestorePodsOptions>();
    });
  });
});
