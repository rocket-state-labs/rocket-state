import { describe, it, expectTypeOf } from 'vitest';
import { atom, createStore, getDefaultStore } from 'jotai/vanilla';
import { atomWithReducer, atomWithReset } from 'jotai/vanilla/utils';
import {
  reportJotaiAtoms,
  type JotaiAtom,
  type JotaiFamily,
  type JotaiStore,
  type ReportJotaiAtomsOptions,
} from '../src/adapters/jotai';

const countAtom = atom(0);
const doubledAtom = atom((get) => get(countAtom) * 2);
const resettableAtom = atomWithReset('all');
const asyncAtom = atom(async () => [1, 2]);
const nullableAtom = atom<string | null>(null);
const incrementAtom = atom(null, (get, set) => set(countAtom, get(countAtom) + 1));

/** Whether `reportJotaiAtoms` takes these atoms, by the labels they are given. */
type TakesAtoms<Atoms extends Record<string, JotaiAtom<unknown>>> = Atoms extends Parameters<
  typeof reportJotaiAtoms<Atoms>
>[1]
  ? true
  : false;

describe('the types of reportJotaiAtoms', () => {
  it("takes Jotai's own stores without a cast", () => {
    expectTypeOf(createStore()).toMatchTypeOf<JotaiStore>();
    expectTypeOf(getDefaultStore()).toMatchTypeOf<JotaiStore>();
  });

  it('refuses what is not a store', () => {
    expectTypeOf<{ get(): number }>().not.toMatchTypeOf<JotaiStore>();
    expectTypeOf(countAtom).not.toMatchTypeOf<JotaiStore>();
  });

  it("takes Jotai's atoms without a cast: primitive, derived, async, of `jotai/utils`", () => {
    expectTypeOf(countAtom).toMatchTypeOf<JotaiAtom<number>>();
    expectTypeOf<
      TakesAtoms<{
        Count: typeof countAtom;
        Doubled: typeof doubledAtom;
        Filter: typeof resettableAtom;
        Numbers: typeof asyncAtom;
        Name: typeof nullableAtom;
      }>
    >().toEqualTypeOf<true>();
  });

  it('refuses a write-only atom, which holds no state, and what is not an atom', () => {
    expectTypeOf<TakesAtoms<{ Increment: typeof incrementAtom }>>().toEqualTypeOf<false>();
    expectTypeOf<{ Total: number }>().not.toMatchTypeOf<Parameters<typeof reportJotaiAtoms>[1]>();
  });

  it('takes every atom that can be written as an action: write-only, primitive, reducer', () => {
    const counterAtom = atomWithReducer(0, (count: number, by: number) => count + by);
    expectTypeOf({
      actions: { Increment: incrementAtom, Count: countAtom, Counter: counterAtom },
    }).toMatchTypeOf<ReportJotaiAtomsOptions>();
    expectTypeOf({ actions: undefined }).toMatchTypeOf<ReportJotaiAtomsOptions>();
  });

  it('refuses an atom that cannot be written as an action', () => {
    expectTypeOf({
      actions: { Doubled: doubledAtom },
    }).not.toMatchTypeOf<ReportJotaiAtomsOptions>();
  });

  it('takes a family that can list its members, as `atomFamily()` of jotai-family types it', () => {
    type CountFamily = {
      (id: number): typeof countAtom;
      getParams(): Iterable<number>;
      unstable_listen(
        callback: (event: {
          type: 'CREATE' | 'REMOVE';
          param: number;
          atom: typeof countAtom;
        }) => void,
      ): () => void;
      remove(id: number): void;
    };
    expectTypeOf<CountFamily>().toMatchTypeOf<JotaiFamily<number>>();
  });

  it('refuses a function that cannot list the atoms it makes', () => {
    expectTypeOf<(id: number) => typeof countAtom>().not.toMatchTypeOf<JotaiFamily<number>>();
  });
});
