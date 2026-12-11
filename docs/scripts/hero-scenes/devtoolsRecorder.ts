/**
 * Stands in for the Redux DevTools browser extension, which cannot run here: it implements the
 * part of `__REDUX_DEVTOOLS_EXTENSION__` (and `_COMPOSE__`, which Redux Toolkit uses) that the
 * libraries call, and writes down every action they send it. What it records is what the
 * extension's action list would show.
 *
 * A setup file of the captures, so that it is in place before any library is imported: Redux
 * Toolkit looks for the extension as it loads.
 */

/** One message a library sent to the extension: the action's type, as its list shows it. */
export interface DevtoolsMessage {
  instance: string;
  type: string;
}

const messages: DevtoolsMessage[] = [];

/** Every message sent so far in this file's run, oldest first. */
export function recordedDevtoolsMessages(): DevtoolsMessage[] {
  return messages;
}

function record(instance: string, action: unknown): void {
  const type = typeof action === 'string' ? action : (action as { type?: unknown } | null)?.type;
  if (typeof type === 'string') {
    messages.push({ instance, type });
  }
}

function connect(options: { name?: string } = {}) {
  const instance = options.name ?? '';
  return {
    init: () => {},
    send: (action: unknown) => record(instance, action),
    subscribe: () => () => {},
    unsubscribe: () => {},
    error: () => {},
  };
}

interface Store {
  dispatch(action: unknown): unknown;
}
type StoreCreator = (...args: unknown[]) => Store;
type Enhancer = (next: StoreCreator) => StoreCreator;

/** What Redux's `compose` would make of the enhancers, with each dispatched action recorded. */
function compose(options: { name?: string } = {}) {
  return (...enhancers: Enhancer[]): Enhancer =>
    (createStore) =>
    (...args) => {
      const enhanced = enhancers.reduceRight((next, enhancer) => enhancer(next), createStore);
      const store = enhanced(...args);
      const dispatch = (action: unknown): unknown => {
        const result = store.dispatch(action);
        record(options.name ?? '', action);
        return result;
      };
      return { ...store, dispatch };
    };
}

Object.assign(globalThis, {
  __REDUX_DEVTOOLS_EXTENSION__: { connect, disconnect: () => {} },
  __REDUX_DEVTOOLS_EXTENSION_COMPOSE__: compose,
});
