import * as xstateStore from '@xstate/store';
import { xstateStoreMajor } from './adapters.xstate.release';

/**
 * Stores made as each major of XState Store makes them: `createStore(context, transitions)`
 * in 1.x and 2.x, `createStore({ context, on })` from 3.0.0 on. The tests read them through
 * this one shape, so that each test runs on every release.
 */

export interface CartContext {
  items: string[];
}

/** A store of any major, as the tests use it. */
export interface TestStore {
  send(event: { type: string; [field: string]: unknown }): void;
  subscribe(observer: { next: () => void }): { unsubscribe(): void };
  inspect?: (observer: { next: (inspectionEvent: unknown) => void }) => { unsubscribe(): void };
  select?: (selector: (context: CartContext) => unknown) => {
    get(): unknown;
    subscribe(observer: { next: () => void }): { unsubscribe(): void };
  };
  with?: (extension: unknown) => TestStore;
  trigger?: Record<string, (payload?: object) => void>;
}

/** What a transition is handed beside the context and the event (3.0.0 on). */
export interface Enqueue {
  [name: string]: unknown;
  emit: Record<string, (payload?: object) => void>;
  trigger: Record<string, (payload?: object) => void>;
}

type Transition = (context: CartContext, event: never, enqueue: Enqueue) => CartContext;

/** `add` puts an item in, `keep` returns the context it was given, and `extra` adds others. */
export function createCartStore(extra: Record<string, Transition> = {}): TestStore {
  const transitions: Record<string, Transition> = {
    add: (context, event: { item: string }) => ({ items: [...context.items, event.item] }),
    keep: (context) => context,
    ...extra,
  };
  const createStore = xstateStore.createStore as unknown as (
    ...createArguments: unknown[]
  ) => TestStore;
  const context: CartContext = { items: [] };
  return xstateStoreMajor >= 3
    ? createStore({ context, on: transitions, emits: { announced: () => {} } })
    : createStore(context, transitions);
}

/** A function of `@xstate/store` that a release may not have: `createAtom` from 3.5.0 on, ... */
export function storeFunction<Name extends string>(
  name: Name,
): (...functionArguments: never[]) => never {
  return (xstateStore as unknown as Record<string, (...functionArguments: never[]) => never>)[name];
}

/** Imports an entry of `@xstate/store` that a release may not have (`/undo`, `/persist`). */
export async function importStoreEntry(entry: string): Promise<Record<string, unknown>> {
  return (await import(/* @vite-ignore */ `@xstate/store/${entry}`)) as Record<string, unknown>;
}
