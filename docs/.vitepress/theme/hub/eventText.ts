/**
 * How the library pages write what an agent reads, in a line: an action, a value, one
 * change. Every visual of the hub that shows an event (the live stage, an event drawn
 * field by field, a row of a before-and-after, a replay) writes it with these, so that the
 * same event reads the same everywhere. What is written is the event the server returned;
 * only its spacing is the page's.
 */

/** A key that JavaScript can write bare: `type`, not `"type"`. */
const BARE_KEY = /^[A-Za-z_$][\w$]*$/;

/**
 * A value on one line, as code writes it: `{ type: "cart/added", payload: "fuel-cell" }`.
 * Past `mostCharacters` it is cut with `…`, so that a long state never breaks a row.
 */
export function inlineValue(value: unknown, mostCharacters = 96): string {
  const text = writeInline(value);
  return text.length > mostCharacters ? `${text.slice(0, mostCharacters - 1)}…` : text;
}

function writeInline(value: unknown): string {
  if (value === undefined) {
    return 'undefined';
  }
  if (Array.isArray(value)) {
    return `[${value.map(writeInline).join(', ')}]`;
  }
  if (typeof value === 'object' && value !== null) {
    const fields = Object.entries(value).map(
      ([key, fieldValue]) => `${BARE_KEY.test(key) ? key : JSON.stringify(key)}: ${writeInline(fieldValue)}`,
    );
    return fields.length === 0 ? '{}' : `{ ${fields.join(', ')} }`;
  }
  return JSON.stringify(value);
}

/** One change of an event, as `detail: "changes"` returns it. */
export interface EventChange {
  path: string;
  before?: unknown;
  after?: unknown;
  inserted?: true;
  removed?: true;
  reordered?: true;
}

/** A change, ready to draw: its path, and what it held before and holds after, in words. */
export interface ChangeText {
  path: string;
  before: string | undefined;
  after: string | undefined;
  /** `inserted`, `removed` or `reordered` where the server says so. */
  mark: string | undefined;
}

/** A side that is absent did not exist: it is drawn as nothing, not as `undefined`. */
export function describeChange(change: EventChange): ChangeText {
  const hasBefore = 'before' in change;
  const hasAfter = 'after' in change;
  let mark: string | undefined;
  if (change.inserted === true) {
    mark = 'inserted';
  } else if (change.removed === true) {
    mark = 'removed';
  } else if (change.reordered === true) {
    mark = 'reordered';
  }
  return {
    path: change.path,
    before: hasBefore ? inlineValue(change.before, 48) : undefined,
    after: hasAfter ? inlineValue(change.after, 48) : undefined,
    mark,
  };
}

/** The fields an event of a list may carry beside its changes, in the order the server writes them. */
export const EVENT_FLAGS = ['ended', 'changedInPlace'] as const;

/** `redux/Shop` into its source and its label: the label may hold a `/` of its own. */
export function splitType(type: string): { source: string; label: string } {
  const slash = type.indexOf('/');
  return slash === -1
    ? { source: type, label: '' }
    : { source: type.slice(0, slash), label: type.slice(slash + 1) };
}

/**
 * An event's `origin`, where it has one: where the change came from, as the library says it
 * (`persist`, `reset`, the component that made the call, the actor that sent an event). A name,
 * written as it is. Every visual that draws an event draws it before the action.
 */
export function originOf(event: { origin?: unknown }): string | undefined {
  return typeof event.origin === 'string' ? event.origin : undefined;
}

/** An event in a sentence, for a screen reader: its type, its origin, its action's type, its error. */
export function describeEventInWords(event: Record<string, unknown>): string {
  const origin = originOf(event);
  const action = (event.action as { type?: unknown } | undefined)?.type;
  return [
    event.type,
    origin === undefined ? undefined : `origin ${origin}`,
    action,
    event.error,
  ]
    .filter((part) => typeof part === 'string')
    .join(', ');
}

/**
 * The sources whose adapter names the cause of a change, an action (a Redux action, a name
 * given to Zustand's `set`, a MobX action, an XState event, the cache's action of TanStack
 * Query, a reducer hook's action). For these an event without one is worth saying so: it is a
 * change no action made. The others (Valtio, Jotai, Legend-State, Recoil, `useState`, a
 * store of `reportStore()`) name none, or name one only now and then, and a row of theirs
 * leaves an absent action out rather than repeat "none".
 */
const SOURCES_THAT_NAME_ACTIONS = new Set([
  'redux',
  'zustand',
  'mobx',
  'xstate',
  'xstateStore',
  'tanstackQuery',
  'useReducer',
  'useActionState',
  'useOptimistic',
]);

/** Whether a row of this type says that its event has no action. */
export function drawsAbsentAction(type: string): boolean {
  return SOURCES_THAT_NAME_ACTIONS.has(splitType(type).source);
}
