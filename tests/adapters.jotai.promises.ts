import { atom, createStore } from 'jotai/vanilla';

/**
 * What a pending async atom is written as on the wire: its promise. Jotai 2.0.0 to 2.8.4
 * write `status = 'pending'` on the promise an async atom holds (for React's `use()`, in
 * `vanilla.js`), which the wire writes beside the tag; from 2.9.0 nothing is written on it.
 */
export const PENDING: object = (() => {
  const promise = createStore().get(atom(() => new Promise<never>(() => {}))) as {
    status?: unknown;
  };
  return promise.status === 'pending'
    ? { __type: 'Promise', value: { status: 'pending' } }
    : { __type: 'Promise' };
})();
