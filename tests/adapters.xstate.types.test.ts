import { describe, it, expectTypeOf } from 'vitest';
import type {
  createActor as xstateCreateActor,
  createMachine as xstateCreateMachine,
} from 'xstate';
import type {
  useActorRef as xstateUseActorRef,
  useMachine as xstateUseMachine,
} from '@xstate/react';
import {
  reportXStateActor,
  xstateInspector,
  type ReportXStateActorOptions,
  type XStateActor,
  type XStateActorState,
  type XStateInspector,
} from '../src/adapters/xstate';

/**
 * The real objects of XState 5 and `@xstate/react` fit the adapter's types with no cast.
 * Nothing of either library is called here, only typed: the actors are made in functions
 * that never run, so this file loads on every release.
 */

declare const createActor: typeof xstateCreateActor;
declare const createMachine: typeof xstateCreateMachine;
declare const useActorRef: typeof xstateUseActorRef;
declare const useMachine: typeof xstateUseMachine;

const createCheckoutMachine = () =>
  createMachine({
    context: { items: 0 },
    on: { ADD: {} },
  });
declare const checkoutMachine: ReturnType<typeof createCheckoutMachine>;

describe('the types of the XState adapter', () => {
  it('takes an actor made with createActor and one made by useActorRef', () => {
    const reportCheckout = () =>
      reportXStateActor(createActor(checkoutMachine).start(), { identify: 'Checkout' });
    const reportInComponent = () =>
      reportXStateActor(useActorRef(checkoutMachine), { identify: 'Checkout' });

    expectTypeOf<
      ReturnType<typeof xstateCreateActor<typeof checkoutMachine>>
    >().toExtend<XStateActor>();
    expectTypeOf(reportCheckout).returns.toEqualTypeOf<() => void>();
    expectTypeOf(reportInComponent).returns.toEqualTypeOf<() => void>();
  });

  it('is an inspector that createActor and useMachine take as their `inspect` option', () => {
    const inspect = xstateInspector({ identify: 'Checkout' });
    const startInspected = () => createActor(checkoutMachine, { inspect }).start();
    const useInspected = () => useMachine(checkoutMachine, { inspect });

    expectTypeOf(inspect).toEqualTypeOf<XStateInspector>();
    expectTypeOf(startInspected).toBeFunction();
    expectTypeOf(useInspected).toBeFunction();
  });

  it('hands `select` the plain state, and `ignoreEvent` an event with a type', () => {
    const options: ReportXStateActorOptions = {
      identify: 'Checkout',
      select: (state) => ({ value: state.value, status: state.status }),
      ignoreEvent: (event) => event.type === 'POINTER_MOVE',
    };

    expectTypeOf(options.select).parameter(0).toEqualTypeOf<XStateActorState>();
    expectTypeOf<{
      identify: string;
      select: undefined;
      ignoreEvent: undefined;
    }>().toExtend<ReportXStateActorOptions>();
  });

  it('refuses options without a label', () => {
    expectTypeOf<{}>().not.toExtend<ReportXStateActorOptions>();
  });
});
