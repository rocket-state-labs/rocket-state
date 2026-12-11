import React from 'react';
import { describe, expect, expectTypeOf, it } from 'vitest';
import { useMemo, useReducer, useState, type ReportedHookOptions } from '../src/adapters/react';

/**
 * The types of the hooks, against React's own as installed. `typesOnly` is type-checked
 * and never called: no hook runs outside a component.
 */

/** `true` when `Hook` can be called with `Arguments`, by one of its signatures. */
type Accepts<Hook, Arguments extends unknown[]> = Hook extends (...args: Arguments) => unknown
  ? true
  : false;

interface Form {
  email: string;
}
type FormAction = { type: 'type'; email: string } | { type: 'reset' };
declare function formReducer(form: Form, action: FormAction): Form;
declare function toggleReducer(isOn: boolean): boolean;
declare function initForm(email: string): Form;

const LABEL: ReportedHookOptions = { identify: 'Form' };

/** One signature of each hook: its overload of that many type arguments, made concrete. */
type ReducerWithoutInit = typeof useReducer<Form, [FormAction]>;
type ReducerWithInit = typeof useReducer<Form, string, [FormAction]>;
type MemoOfNumber = typeof useMemo<number>;

function typesOnly() {
  // useState: what React's returns, in every form
  const reactCount = React.useState(0);
  const reactLazy = React.useState(() => 'lazy');
  const reactList = React.useState<string[]>([]);
  const reactOptional = React.useState<number>();
  const reactEmpty = React.useState();
  expectTypeOf(useState(0)).toEqualTypeOf(reactCount);
  expectTypeOf(useState(0, LABEL)).toEqualTypeOf(reactCount);
  expectTypeOf(useState(() => 'lazy', LABEL)).toEqualTypeOf(reactLazy);
  expectTypeOf(useState<string[]>([], LABEL)).toEqualTypeOf(reactList);
  expectTypeOf(useState<number>()).toEqualTypeOf(reactOptional);
  expectTypeOf(useState()).toEqualTypeOf(reactEmpty);
  // (An object that comes first is the initial state, whatever its fields: the label is second)
  expectTypeOf(useState({ identify: 'state' })).toEqualTypeOf<
    [{ identify: string }, React.Dispatch<React.SetStateAction<{ identify: string }>>]
  >();

  // useReducer: the state, and a dispatch that takes what React's takes
  const reactForm = React.useReducer(formReducer, { email: '' });
  const reactInitialised = React.useReducer(formReducer, 'a@b.c', initForm);
  const reactToggle = React.useReducer(toggleReducer, false);
  expectTypeOf(useReducer(formReducer, { email: '' })).toEqualTypeOf(reactForm);
  expectTypeOf(useReducer(formReducer, { email: '' }, LABEL)).toEqualTypeOf(reactForm);
  expectTypeOf(useReducer(formReducer, 'a@b.c', initForm)).toEqualTypeOf(reactInitialised);
  expectTypeOf(useReducer(formReducer, 'a@b.c', initForm, LABEL)).toEqualTypeOf(reactInitialised);
  expectTypeOf(useReducer(toggleReducer, false, LABEL)).toEqualTypeOf(reactToggle);
  const [, dispatchForm] = useReducer(formReducer, { email: '' }, LABEL);
  const [, toggle] = useReducer(toggleReducer, false, LABEL);
  expectTypeOf(dispatchForm).parameters.toEqualTypeOf<[action: FormAction]>();
  expectTypeOf(toggle).parameters.toEqualTypeOf<[]>();
  // (What React 16.8 to 18 call its type: the same function)
  expectTypeOf(dispatchForm).toEqualTypeOf<React.Dispatch<FormAction>>();
  expectTypeOf<Accepts<typeof dispatchForm, [{ type: 'unknown' }]>>().toEqualTypeOf<false>();

  // useMemo: the value, typed as React's
  const reactMemo = React.useMemo(() => 4, []);
  expectTypeOf(useMemo(() => 4, [], LABEL)).toEqualTypeOf(reactMemo);
  expectTypeOf(useMemo(() => ({ total: 1 }), undefined)).toEqualTypeOf<{ total: number }>();
}

describe('the types of the hooks', () => {
  it('are React’s own, in every form, with and without a label', () => {
    expect(typeof typesOnly).toBe('function');
  });

  it('take the label after init, and never one in place of the other', () => {
    // (`init` is a function and the label an object: neither passes for the other)
    expectTypeOf<
      Accepts<ReducerWithoutInit, [typeof formReducer, Form, ReportedHookOptions]>
    >().toEqualTypeOf<true>();
    expectTypeOf<
      Accepts<ReducerWithoutInit, [typeof formReducer, Form, () => Form]>
    >().toEqualTypeOf<false>();
    expectTypeOf<
      Accepts<ReducerWithInit, [typeof formReducer, string, typeof initForm, ReportedHookOptions]>
    >().toEqualTypeOf<true>();
    expectTypeOf<
      Accepts<ReducerWithInit, [typeof formReducer, string, ReportedHookOptions, typeof initForm]>
    >().toEqualTypeOf<false>();
    expectTypeOf<
      Accepts<ReducerWithInit, [typeof formReducer, string, ReportedHookOptions]>
    >().toEqualTypeOf<false>();
  });

  it('take the label of useMemo after the list, never in its place', () => {
    expectTypeOf<
      Accepts<MemoOfNumber, [() => number, [], ReportedHookOptions]>
    >().toEqualTypeOf<true>();
    expectTypeOf<
      Accepts<MemoOfNumber, [() => number, ReportedHookOptions]>
    >().toEqualTypeOf<false>();
  });

  it('take a label that is an object with a name, and nothing else', () => {
    expectTypeOf(useState<number>).toBeCallableWith(0, { identify: 'Count' });
    expectTypeOf<{ label: string }>().not.toExtend<ReportedHookOptions>();
    expectTypeOf<typeof initForm>().not.toExtend<ReportedHookOptions>();
  });
});
